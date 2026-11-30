"""Offline contract consistency checks; no HTTP calls to providers or remote refs.

Compare every canonical standalone schema to its resolved OpenAPI counterpart.
Normalize only schema annotations (title/description/$id/$schema) and ordering of
set-valued keywords; retain all validation keywords, defaults, and property names.
This is structural parity for this contract, not a general JSON Schema theorem prover.
"""
from copy import deepcopy
import json
from pathlib import Path
import re
import sys
import yaml
from jsonschema import Draft7Validator, Draft202012Validator, FormatChecker
from openapi_spec_validator import validate

ROOT = Path(__file__).resolve().parents[1]
SCHEMAS = ROOT / "json-schema"
MAPPING = {
    "capabilities": "Capabilities",
    "offer": "Offer",
    "offers-response": "OffersResponse",
    "hold-request": "HoldRequest",
    "hold-response": "Hold",
    "error": "Error",
    "handoff-context": "Handoff",
    "confirm-request": "ConfirmRequest",
    "booking-event-page": "BookingEventPage",
    "booking-event": "BookingEventPage/properties/events/items",
    "cancel-request": "CancelRequest",
    "cancel-response": "CancelResponse",
    "interop-log-response": "InteropLogResponse",
    "interop-log-entry": "InteropLogResponse/properties/logs/items",
    "status-vocabulary": "StatusVocabulary",
}

class UniqueLoader(yaml.SafeLoader):
    pass

def unique_pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError(f"Duplicate mapping key: {key}")
        out[key] = value
    return out

def unique_yaml(loader, node):
    return unique_pairs(loader.construct_pairs(node, deep=True))

UniqueLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, unique_yaml
)

def read_yaml(text):
    return yaml.load(text, Loader=UniqueLoader)

def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_pairs)

def load_schemas():
    files = sorted(SCHEMAS.glob("*.schema.json"))
    schemas = {p.name.removesuffix(".schema.json"): read_json(p) for p in files}
    assert set(schemas) == set(MAPPING), "Unexpected or missing standalone schema"
    for name, schema in schemas.items():
        assert schema["$schema"] == "http://json-schema.org/draft-07/schema#", name
        Draft7Validator.check_schema(schema)
    return schemas

def pointer(obj, path):
    for part in path.split("/"):
        obj = obj[part.replace("~1", "/").replace("~0", "~")]
    return obj

def resolve(value, doc, schemas, seen=()):
    if isinstance(value, list):
        return [resolve(v, doc, schemas, seen) for v in value]
    if not isinstance(value, dict):
        return value
    if "$ref" in value:
        assert set(value) == {"$ref"}, "Unsupported ref siblings; review explicitly"
        ref = value["$ref"]
        assert ref not in seen, f"Reference cycle: {ref}"
        if ref.startswith("#/components/schemas/"):
            target = pointer(doc, ref[2:])
        else:
            match = re.fullmatch(r"\./json-schema/([a-z0-9-]+)\.schema\.json", ref)
            assert match and match[1] in schemas, f"Unapproved ref: {ref}"
            target = schemas[match[1]]
        return resolve(target, doc, schemas, (*seen, ref))
    return {k: resolve(v, doc, schemas, seen) for k, v in value.items()}

# Deliberately schema-aware: a field named "description" remains a field.
# Unknown keywords fail closed rather than silently disappearing.
ANNOTATIONS = {"title", "description", "$id", "$schema"}
SCALAR = {"type", "const", "enum", "required", "default", "format", "pattern",
          "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"}
SINGLE = {"items", "additionalProperties", "if", "then", "else", "not"}
MULTI = {"allOf", "anyOf", "oneOf"}

def normalize(schema):
    if isinstance(schema, bool):
        return schema
    out = {}
    for k, v in schema.items():
        if k in ANNOTATIONS:
            continue
        if k == "properties":
            out[k] = {name: normalize(s) for name, s in v.items()}
        elif k in SINGLE:
            out[k] = normalize(v)
        elif k in MULTI:
            out[k] = [normalize(s) for s in v]
        elif k in SCALAR:
            out[k] = sorted(v, key=lambda x: json.dumps(x, sort_keys=True)) if k in {"required", "enum", "type"} and isinstance(v, list) else v
        else:
            raise AssertionError(f"Unreviewed schema keyword: {k}")
    return out

def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))

def same(left, right, label):
    a, b = normalize(left), normalize(right)
    if canonical(a) != canonical(b):
        def diff(x, y, path):
            if isinstance(x, dict) and isinstance(y, dict):
                for k in sorted(set(x) | set(y)):
                    if k not in x or k not in y:
                        return f"{path}/{k}: missing on {'OpenAPI' if k not in x else 'JSON Schema'} side"
                    if canonical(x[k]) != canonical(y[k]):
                        return diff(x[k], y[k], f"{path}/{k}")
            return f"{path}: {x!r} != {y!r}"
        raise AssertionError(f"{label}: {diff(a, b, '')}")

def parity(doc, schemas):
    components = doc["components"]["schemas"]
    expected = {v.split("/")[0] for v in MAPPING.values()} | {"Customer", "Voucher"}
    assert set(components) == expected, "Unmapped or missing OpenAPI component"
    resolved = {name: resolve(schema, doc, schemas) for name, schema in components.items()}
    for name, location in MAPPING.items():
        same(pointer(resolved, location), schemas[name], name)
    same(resolved["Customer"], schemas["hold-request"]["properties"]["customer"], "Customer")
    same(resolved["Voucher"], schemas["hold-response"]["properties"]["voucher"], "Voucher")
    return resolved

# Check every documented JSON body/response against its intended component.
# Resolving only components would not catch a wrong schema attached to an operation.
OPERATIONS = {
    "getCapabilities": ("get", "/interop/capabilities", None, {"200": "Capabilities", "401": "Error", "503": "Error"}),
    "getOffers": ("get", "/interop/offers", None, {"200": "OffersResponse", "400": "Error", "401": "Error", "503": "Error"}),
    "createHold": ("post", "/interop/holds", ("HoldRequest", True), {"201": "Hold", "200": "Hold", "400": "Error", "401": "Error", "409": "Error", "422": "Error"}),
    "getHold": ("get", "/interop/holds/{holdId}", None, {"200": "Hold", "401": "Error", "404": "Error"}),
    "confirmHold": ("post", "/interop/holds/{holdId}/confirm", ("ConfirmRequest", False), {"200": "Hold", "400": "Error", "401": "Error", "404": "Error", "409": "Error"}),
    "releaseHold": ("post", "/interop/holds/{holdId}/release", None, {"200": "Hold", "401": "Error", "404": "Error", "409": "Error"}),
    "getBookingEvents": ("get", "/interop/booking-events", None, {"200": "BookingEventPage", "400": "Error", "401": "Error", "503": "Error"}),
    "cancelReservation": ("post", "/interop/holds/{holdId}/cancel", ("CancelRequest", True), {"200": "CancelResponse", "400": "Error", "401": "Error", "404": "Error", "409": "Error"}),
    "getInteropLog": ("get", "/interop/log", None, {"200": "InteropLogResponse", "400": "Error", "401": "Error", "403": "Error"}),
}

def operation_parity(doc, schemas, resolved):
    assert len(doc["paths"]) == len(OPERATIONS)
    for operation_id, (verb, route, request, responses) in OPERATIONS.items():
        item = doc["paths"][route]
        assert set(item) == {verb}, route
        op = item[verb]
        assert op["operationId"] == operation_id
        security = "eventReaderToken" if operation_id == "getBookingEvents" else "staffToken" if operation_id == "getInteropLog" else "partnerToken"
        assert op.get("security", doc["security"]) == [{security: []}], operation_id
        if request is None:
            assert "requestBody" not in op, operation_id
        else:
            name, required = request
            assert op["requestBody"]["required"] is required
            same(resolve(op["requestBody"]["content"]["application/json"]["schema"], doc, schemas), resolved[name], operation_id + " request")
        assert set(op["responses"]) == set(responses), operation_id
        for code, name in responses.items():
            body = op["responses"][code]["content"]
            assert set(body) == ({"application/json", "text/csv"} if operation_id == "getInteropLog" and code == "200" else {"application/json"})
            same(resolve(body["application/json"]["schema"], doc, schemas), resolved[name], operation_id + " " + code)
            if "text/csv" in body:
                assert body["text/csv"]["schema"] == {"type": "string"}

def check(doc, schemas):
    assert doc["openapi"] == "3.1.0" and doc["info"]["version"] == "0.3.0"
    resolved = parity(doc, schemas)
    operation_parity(doc, schemas, resolved)
    # Bundle every schema reference locally. No remote resolver or provider network.
    bundled = resolve(doc, doc, schemas)
    validate(bundled)
    # Every schema is also valid under OpenAPI 3.1's JSON Schema 2020-12 validation subset.
    for name, schema in resolved.items():
        Draft202012Validator.check_schema(normalize(schema))
    return resolved

def boundary_cases(resolved, schemas):
    # Exercise shared validation keywords under both actual dialects, with format checking enabled.
    fmt = FormatChecker()
    pay = lambda amount: {"payment": {"method": "simulated", "reference": "PAY_1", "amount": amount}}
    event = {"eventId":"hotel:1","sequence":1,"provider":"hotel","type":"booking.created",
             "schemaVersion":"1","resourceId":"H-01","visitDate":"2026-12-12",
             "quantity":1,"status":"reserved","occurredAt":"2026-12-01T00:00:00.000Z"}
    hold = {"holdId":"H1","offerId":"O","externalRef":"REF","reservationState":"awaiting_payment",
            "paymentState":"unpaid","totalPrice":100,"currency":"IDR","expiresAt":"2026-12-01T00:15:00Z"}
    cancelled = {**hold, "reservationState":"cancelled", "expiresAt":None}
    receipt = {"method":"simulated","reference":"PAY_1","paidAt":"2026-12-01T00:00:00Z"}
    paid_cancel = {**cancelled,"paymentState":"paid","payment":receipt}
    partial = {**paid_cancel,"paymentState":"partially_refunded"}
    cases = {
        "confirm-request": [({}, True), (pay(0), True), (pay(9007199254740991), True),
                            (pay(9007199254740992), False), (pay(-1), False), (pay(1.5), False),
                            ({"payment":{"method":"card","reference":"PAY_1","amount":1}}, False)],
        "booking-event": [(event, True), ({**event, "previousDate":None}, True), ({**event,"schemaVersion":1},False),
                          ({**event,"email":"fixture@example.test"},False), ({**event,"visitDate":"2026-02-30"},False)],
        "hold-response": [(hold,True), ({**hold,"reservationState":"reserved"},False),
                          ({**hold,"reservationState":"reserved","voucher":{"code":"V","note":"fixture"}},True),
                          (cancelled,True), ({**cancelled,"refundAmount":0},True),
                          ({**cancelled,"refundAmount":1},False), (paid_cancel,False),
                          ({**paid_cancel,"refundAmount":0},True),
                          ({**paid_cancel,"paymentState":"refunded","refundAmount":100},True),
                          ({**paid_cancel,"paymentState":"refunded"},False),
                          (partial,False), ({**partial,"refundAmount":50},True),
                          ({**partial,"refundAmount":0},False),
                          ({**partial,"refundAmount":-1},False),
                          ({**partial,"refundAmount":1.5},False),
                          ({**partial,"refundAmount":"50"},False),
                          ({**partial,"refundAmount":None},False),
                          ({**partial,"refundAmount":9007199254740992},False),
                          ({**hold,"refundAmount":0},False),
                          ({**cancelled,"paymentState":"partially_refunded","refundAmount":50},False),
                          ({**cancelled,"paymentState":"not_applicable","refundAmount":0},True)],
        "status-vocabulary": [({"orderStatus":"pending_confirmation","paymentState":"partially_refunded"},True),
                              ({"paymentState":"not_applicable"},True), ({"orderStatus":"UNKNOWN"},False)],
        "booking-event-page": [({"events":[{**event,"paymentState":"partially_refunded","status":"cancelled"}],"nextCursor":1,"hasMore":False},True)],
        "interop-log-response": [({"logs":[],"nextCursor":None,"hasMore":False},True),({"logs":[]},False)],
        "cancel-response": [({"reservationState":"cancelled","paymentState":"partially_refunded","refundAmount":5},True),
                            ({"reservationState":"cancelled","paymentState":"paid","refundAmount":0},True),
                            ({"reservationState":"cancelled","paymentState":"refunded","refundAmount":-1},False),
                            ({"reservationState":"cancelled","paymentState":"unpaid","refundAmount":0},True),
                            ({"reservationState":"cancelled","paymentState":"not_applicable","refundAmount":0},True),
                            ({"reservationState":"cancelled","paymentState":"unpaid","refundAmount":1},False),
                            ({"reservationState":"cancelled","paymentState":"not_applicable","refundAmount":1},False),
                            ({"reservationState":"cancelled","paymentState":"paid","refundAmount":1},False),
                            ({"reservationState":"cancelled","paymentState":"partially_refunded","refundAmount":0},False)],
    }
    count = 0
    for name, instances in cases.items():
        legacy = Draft7Validator(schemas[name], format_checker=fmt)
        modern = Draft202012Validator(normalize(pointer(resolved, MAPPING[name])), format_checker=fmt)
        for value, expected in instances:
            assert legacy.is_valid(value) == expected == modern.is_valid(value), f"{name}: boundary mismatch"
            count += 1
    return count

def negative_tests(doc, schemas):
    def must_fail(label, fn):
        try:
            fn()
        except (AssertionError, ValueError, KeyError, yaml.YAMLError):
            return
        raise AssertionError("Regression was not detected: " + label)
    must_fail("duplicate YAML components", lambda: read_yaml("components: {}\ncomponents: {}\n"))
    must_fail("duplicate JSON key", lambda: json.loads('{"type":"string","type":"integer"}', object_pairs_hook=unique_pairs))
    def modify(label, edit):
        d, s = deepcopy(doc), deepcopy(schemas)
        edit(d, s)
        def run():
            r = parity(d, s)
            operation_parity(d, s, r)
        must_fail(label, run)
    modify("payment upper bound", lambda d,s: d["components"]["schemas"]["ConfirmRequest"]["properties"]["payment"]["properties"]["amount"].pop("maximum"))
    modify("lost conditional voucher", lambda d,s: d["components"]["schemas"]["Hold"].pop("allOf"))
    modify("regex drift", lambda d,s: s["hold-response"]["properties"]["holdId"].update(pattern=".*"))
    modify("nested event allows PII", lambda d,s: s["booking-event-page"]["properties"]["events"]["items"].update(additionalProperties=True))
    modify("log entry drift", lambda d,s: s["interop-log-response"]["properties"]["logs"]["items"]["properties"].pop("receiver_action"))
    modify("real description field removed", lambda d,s: s["offer"]["properties"].pop("description"))
    modify("wrong endpoint body", lambda d,s: d["paths"]["/interop/holds/{holdId}/cancel"]["post"]["requestBody"]["content"]["application/json"]["schema"].update({"$ref":"#/components/schemas/ConfirmRequest"}))
    modify("event token replaced", lambda d,s: d["paths"]["/interop/booking-events"]["get"].update(security=[{"partnerToken":[]}]))
    modify("remote ref", lambda d,s: d["components"]["schemas"].update(CancelResponse={"$ref":"https://example.invalid/schema.json"}))
    modify("missing schema", lambda d,s: s.pop("cancel-response"))
    return 12

def main():
    doc = read_yaml((ROOT / "interop-contract.yaml").read_text(encoding="utf-8"))
    schemas = load_schemas()
    resolved = check(doc, schemas)
    print(f"PASS OpenAPI 3.1 full bundled specification validation; {len(resolved)} components")
    print(f"PASS structural schema parity: {len(MAPPING)}/{len(MAPPING)} standalone schemas + Customer/Voucher")
    print(f"PASS operation bindings: {len(OPERATIONS)}/{len(OPERATIONS)} endpoints and credentials")
    print(f"PASS cross-dialect validation: {boundary_cases(resolved, schemas)} boundary cases")
    print(f"PASS negative regression tests: {negative_tests(doc, schemas)}")
    print("No provider requests; not a proof of arbitrary schema semantic equivalence.")

if __name__ == "__main__":
    main()
