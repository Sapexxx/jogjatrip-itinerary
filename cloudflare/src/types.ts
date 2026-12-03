/**
 * Bindings used by the existing JogjaTrip Worker.
 * Keep in sync with wrangler.jsonc. No new paid Cloudflare services required.
 */
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, any>>(): Promise<T | null>;
  all?<T = Record<string, any>>(): Promise<{results:T[]}>;
  run(): Promise<{ meta?: { changes?: number } }>;
}
export interface D1Binding {
  prepare(query: string): D1PreparedStatement;
  batch?(statements:D1PreparedStatement[]):Promise<unknown[]>;
}
export interface WorkerEnv {
  DB: D1Binding;
  ASSETS: { fetch(request: Request): Promise<Response> };
  HOTEL_API_URL?: string;
  WISATA_API_URL?: string;
  TRANSPORT_API_URL?: string;
  HOTEL_PARTNER_TOKEN?: string;
  WISATA_PARTNER_TOKEN?: string;
  WISATA_NEW_PARTNER_TOKEN?: string;
  BOOKING_ENABLED?: string;
  SIMULATED_SERVICE_FEE_IDR?:string;
  INTEROP_CONTRACT03_PRICING_ENABLED?:string;
  INTEROP_CONTRACT03_CHECKOUT_ENABLED?:string;
  INTEROP_CONTRACT03_CANCEL_ENABLED?:string;
  INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED?:string;
  INTEROP_CONTRACT03_MAINTENANCE_ENABLED?:string;
  SINGLE_SERVICE_BUILDER_ENABLED?:string;
  INTEROP_LOG_ENABLED?:string;
  INTEROP_LOG_READ_TOKEN?:string;
  INTEROP_MONITOR_ENABLED?:string;
  PRODUCTION_RELEASE_APPROVED?:string;
  // Secret only; distinct from every partner, event, log and staging token.
  PRODUCTION_RECOVERY_OPERATOR_TOKEN?:string;
  INTEROP_LOG_HOTEL_TOKEN?:string;
  INTEROP_LOG_TRANSPORT_TOKEN?:string;
  INTEROP_LOG_WISATA_TOKEN?:string;
  CUSTOM_BUNDLE_DISCOUNT_PERCENT_2?:string;
  CUSTOM_BUNDLE_DISCOUNT_PERCENT_3?:string;
  // I2: opt-in only; absent is false. Not wired to production routes yet.
  INTEROP_HOLDS?: string;
  // Separate opt-in for read-only provider preflight and D1 preparation; no saga.
  INTEROP_PREPARE_ENABLED?: string;
  // Candidate, prepare-only: explicit opt-in; never authorizes execution.
  INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED?: string;
  TRANSPORT_PARTNER_TOKEN?: string;
  BOOKING_EVENT_ENABLED?:string;
  BOOKING_EVENT_POLL_MODE?:string;
  BOOKING_EVENT_SCOPE?:string;
  BOOKING_EVENT_HOTEL_TOKEN?:string;
  BOOKING_EVENT_TRANSPORT_TOKEN?:string;
  BOOKING_EVENT_WISATA_TOKEN?:string;
  BOOKING_EVENT_OPERATOR_TOKEN?:string;
}
export type ProviderKind = 'hotel' | 'wisata' | 'transport';
export type ReservationStatus =
  | 'NOT_ATTEMPTED' | 'IN_FLIGHT' | 'CONFIRMED' | 'PENDING'
  | 'DECLINED' | 'CANCELLED' | 'FAILED' | 'UNKNOWN';
export interface Customer {
  name: string;
  email: string;
  phone?: string;
}
export type ServiceItem =
  | { type: 'hotel'; hotelId: string; roomId: string; checkIn: string; checkOut: string; guests: number }
  | { type: 'wisata'; destinationId: number; visitDate: string; quantity: number; tier: 'base' | 'plus' }
  | { type: 'transport'; vehicleId: string; startDate: string; endDate: string; withDriver: boolean };
