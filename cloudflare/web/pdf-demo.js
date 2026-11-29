/* PDF reference only. All data is synthetic; never calls /api or stores customer data. */
(()=>{
'use strict';
const rules=window.JTHybridPrompt2, main=document.getElementById('demoMain');
const rup=rules.money, labels={hotel:'Hotel',transport:'Transportasi',wisata:'Wisata'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hotels=[
 ['Pondok Seturan','Sleman',275000,8,2,'Sarapan',3.2],
 ['Wisma Taman Sari','Taman Sari',320000,6,2,'Sarapan',1.5],
 ['Griya Kota Malioboro','Malioboro',395000,2,2,'Sarapan',0.9],
 ['Harper Malioboro Yogyakarta','Malioboro',425000,3,3,'Sarapan, Kursi roda',0.1],
 ['Hotel Sekar Malioboro','Malioboro',440000,5,3,'Sarapan, Kolam renang',0.4],
 ['Langgeng Resort Prambanan','Prambanan',780000,1,4,'Sarapan, Kolam renang, Kursi roda',1.2]
];
const vehicles=[
 ['Honda Beat','Motor','Lepas kunci','Matic',70000,7,0,'2 helm · 2 orang'],
 ['Yamaha NMAX 155','Motor','Lepas kunci','Matic',90000,3,0,'2 helm · 2 orang'],
 ['Daihatsu Agya','Mobil','Lepas kunci','Manual',280000,4,500000,'4 penumpang'],
 ['Toyota Avanza','Mobil','Lepas kunci','Matic',380000,2,1000000,'6 penumpang'],
 ['Toyota Avanza + sopir','Mobil','Dengan sopir','Matic',620000,3,0,'10 jam/hari · BBM dan sopir termasuk'],
 ['Toyota Hiace + sopir','Mobil','Dengan sopir','Manual',1100000,1,0,'12 penumpang · BBM dan sopir termasuk']
];
const packages=[
 {id:'heritage',name:'Heritage & Merapi',days:3,people:2,price:2890000,summary:'Candi Prambanan, Tebing Breksi, Lava Tour Merapi, Museum Ullen Sentalu',status:'Tersedia 12–14 Des',activities:[['Candi Prambanan','Tebing Breksi'],['Lava Tour Merapi','Museum Ullen Sentalu'],['Check-out dan kembalikan kendaraan']]},
 {id:'keluarga',name:'Keluarga Santai',days:2,people:4,price:2350000,summary:'Keraton, Taman Sari, Gembira Loka',status:'Sisa 2 kamar',activities:[['Keraton Yogyakarta','Taman Sari'],['Gembira Loka','Check-out']]},
 {id:'pantai',name:'Pantai Gunungkidul',days:2,people:2,price:1980000,summary:'Pantai Indrayanti, Goa Pindul, HeHa Sky View',status:'Penuh 12–14 Des',activities:[['Pantai Indrayanti','Goa Pindul'],['HeHa Sky View','Check-out']]}
];
const baseItems=[
 {id:'nmax',provider:'transport',day:1,time:'08.00',name:'Serah terima kendaraan',desc:'Yamaha NMAX 155 · 3 hari · Stasiun Tugu',stock:'Tersedia 5 unit',price:270000,why:'Sesuai pilihan motor matic dan titik kedatangan.'},
 {id:'keraton',provider:'wisata',day:1,time:'09.00–11.30',name:'Keraton Yogyakarta',desc:'2 tiket · buka 09.00–14.00 · busana sopan',stock:'Kuota 120',price:30000,why:'Cocok dengan minat Sejarah & Budaya.',distance:'2,1 km · ±10 menit'},
 {id:'tamansari',provider:'wisata',day:1,time:'12.00–14.00',name:'Taman Sari Water Castle',desc:'2 tiket masuk',stock:'Kuota 85',price:30000,why:'Dekat dari Keraton.',distance:'1,2 km · ±8 menit'},
 {id:'harper',provider:'hotel',day:1,time:'14.30',name:'Check-in Harper Malioboro',desc:'1 kamar · 2 malam · check-in mulai 14.00',stock:'Sisa 3 kamar',price:850000,why:'Dekat Malioboro dan Stasiun Tugu.',distance:'2,5 km · ±12 menit'},
 {id:'prambanan',provider:'wisata',day:2,time:'08.30–11.30',name:'Candi Prambanan',desc:'2 tiket',stock:'Kuota contoh',price:100000,why:'Sesuai minat sejarah.'},
 {id:'breksi',provider:'wisata',day:2,time:'12.30–15.00',name:'Tebing Breksi',desc:'2 tiket',stock:'Kuota contoh',price:20000,why:'Searah dari Prambanan.'},
 {id:'back',provider:'hotel',day:2,time:'16.30',name:'Kembali ke hotel',desc:'Pengingat perjalanan',price:0,why:'Waktu istirahat.',reminder:true},
 {id:'out',provider:'hotel',day:3,time:'11.00',name:'Check-out hotel',desc:'Pengingat',price:0,reminder:true},
 {id:'return',provider:'transport',day:3,time:'11.00',name:'Kembalikan kendaraan',desc:'Pengingat',price:0,reminder:true}
];
const initial=()=>({scope:rules.scope(),start:'2026-12-12',end:'2026-12-14',adults:2,children:0,budget:2000000,interests:['Sejarah & Budaya','Alam & Pemandangan'],vehicle:'Motor matic',arrival:'Stasiun Tugu · 08.00 WIB',ownHotel:'',day:1,items:baseItems.map(x=>({...x})),undo:null,pkg:'heritage',pkgDay:1,pkgDate:12,pkgHotel:0,pkgApproved:false,hotel:null,car:null,compare:[],filters:{area:'Semua',price:'Semua',facility:[],sort:'Termurah',type:'Semua',driver:'Semua',trans:'Semua',pickup:'Stasiun Tugu'},checkout:null,consent:false,promo:false,method:'QRIS',hold:null,order:null,ticket:0,change:'pending',smallUndo:false,addons:[],log:[]});
let s=initial(),timer=null;
const panel=(body,extra='')=>'<section class="panel '+extra+'">'+body+'</section>';
const badge=p=>'<span class="tag '+p+'">'+labels[p]+'</span>';
const button=(text,action,value='',secondary=false,disabled=false)=>'<button type="button" class="'+(secondary?'secondary':'primary')+'" data-action="'+action+'" data-value="'+esc(value)+'" '+(disabled?'disabled':'')+'>'+esc(text)+'</button>';
const link=(text,route)=>'<a class="back" href="#/'+route+'">'+esc(text)+'</a>';
const opts=(values,value)=>values.map(v=>'<option '+(v===value?'selected':'')+'>'+esc(v)+'</option>').join('');
const field=(label,key,value,type='text',extra='')=>'<label>'+label+'<input type="'+type+'" data-field="'+key+'" value="'+esc(value)+'" '+extra+'></label>';
const select=(label,key,values,value)=>'<label>'+label+'<select data-field="'+key+'">'+opts(values,value)+'</select></label>';
const toggle=(text,action,value,on)=>'<button type="button" class="chip" data-action="'+action+'" data-value="'+esc(value)+'" aria-pressed="'+on+'">'+(on?'✓ ':'')+esc(text)+'</button>';
const status=(text,kind='note')=>'<div class="'+kind+'" role="status">'+esc(text)+'</div>';
const rows=(items)=>items.map(([a,b])=>'<div class="price-row"><span>'+esc(a)+'</span><strong>'+esc(b)+'</strong></div>').join('');
const tabs=(count,current,action)=>'<div class="tabs" role="group" aria-label="Hari perjalanan">'+Array.from({length:count},(_,i)=>toggle('Hari '+(i+1),action,i+1,current===i+1)).join('')+'</div>';
const go=route=>{if(location.hash==='#/'+route)render();else location.hash='#/'+route};
function nights(){return Math.max(1,Math.round((Date.parse(s.end)-Date.parse(s.start))/86400000)||2)}
function dates(){return s.start+' sampai '+s.end+' · '+s.adults+' dewasa · '+s.children+' anak'}
function selectedItems(){return s.items.filter(x=>!x.reminder&&s.scope[x.provider]);}
function customTotal(){const prices={hotel:0,transport:0,wisata:0};for(const x of selectedItems())prices[x.provider]+=x.price;return rules.priceSummary({selected:s.scope,prices})}
function scopeChips(){return '<div class="soft"><strong>Yang ingin dipesan lewat kami</strong><div class="chips">'+Object.keys(labels).map(p=>toggle(labels[p],'scope',p,s.scope[p])).join('')+'</div><small>Yang tidak dipesan tetap menjadi pengingat, tanpa harga dan tanpa menahan stok.</small></div>'}
function summary(total,body=''){return panel('<h2>Ringkasan harga</h2><div class="big" aria-live="polite">'+rup(total)+'</div>'+body+status('Belum ditahan. Harga dan stok contoh; bukan quote penyedia.'),'sticky')}
function home(){
 return '<div class="two hero"><div><h1>Susun liburan Jogja tanpa pindah-pindah aplikasi</h1><p>Hotel, tiket wisata, dan sewa kendaraan dalam satu rencana. Jawab preferensi, periksa rencana, lalu simulasikan satu pembayaran.</p><ol><li><b>Tulis preferensi</b> · tanggal, peserta, minat, kendaraan, anggaran.</li><li><b>Periksa dan ubah rencananya</b> · jadwal, jarak, kuota, harga.</li><li><b>Bayar sekali, terima semua tiket</b> · simulasi voucher tiap penyedia.</li></ol>'+Object.keys(labels).map(badge).join('')+'</div>'+panel('<h2>Susun sendiri</h2><div class="fields">'+field('Tanggal mulai','start',s.start,'date')+field('Tanggal selesai','end',s.end,'date')+field('Dewasa','adults',s.adults,'number','min="1" max="20"')+field('Anak','children',s.children,'number','min="0" max="20"')+field('Anggaran total','budget',s.budget,'number','min="0"')+'</div><small>Anggaran hanya menghitung layanan yang dipilih.</small>'+scopeChips()+(!s.scope.hotel?field('Penginapan Anda (opsional)','ownHotel',s.ownHotel):'')+'<h3>Minat (boleh lebih dari satu)</h3><div class="chips">'+['Sejarah & Budaya','Alam & Pemandangan','Kuliner','Belanja','Seni & Museum'].map(x=>toggle(x,'interest',x,s.interests.includes(x))).join('')+'</div>'+select('Kendaraan','vehicle',['Motor matic','Mobil'],s.vehicle)+field('Titik kedatangan','arrival',s.arrival)+button('Susun rencana saya','go','rencana')+'<small>Tanpa login. Simulasi tidak meminta identitas asli.</small><hr><div class="actions">'+button('Hotel saja','go','hotel',true)+button('Kendaraan saja','go','kendaraan',true)+'</div>')+'</div><h2 id="demoPackages">Paket siap pakai</h2><p>Pilih paket dan tanggal. Semua harga dan stok pada bagian ini adalah contoh PDF.</p><div class="three">'+packages.map(p=>panel('<h3>'+p.name+'</h3><span class="tag">'+p.status+'</span><p>'+p.days+' hari '+(p.days-1)+' malam · '+p.people+' orang</p><p>'+p.summary+'</p><p class="big">'+rup(p.price)+'</p>'+button(p.id==='pantai'?'Pilih 19–21 Des':'Lihat paket','package',p.id))).join('')+'</div>';
}
function itinerary(){
 const sum=customTotal(),left=selectedItems().length;
 return link('← Ubah preferensi','susun')+'<h1>Rencana perjalanan</h1><p>'+esc(dates())+' · '+esc(s.vehicle)+' · '+esc(s.interests.join(', '))+' · '+esc(s.arrival)+'</p>'+scopeChips()+'<div class="two"><div>'+tabs(3,s.day,'day')+status('Contoh: jam buka, check-in, dan kuota cocok untuk jadwal ini.','success')+s.items.filter(x=>x.day===s.day).map((x,i)=>(x.distance?'<p class="distance">'+esc(x.distance)+' (perkiraan)</p>':'')+panel('<div class="item-top"><span><b>'+x.time+'</b> '+badge(x.provider)+' <span class="tag">'+(s.scope[x.provider]&&!x.reminder?'✓ Dipesan di sini':'Hanya rencana')+'</span></span><b>'+(s.scope[x.provider]&&!x.reminder?rup(x.price):'Tidak dipesan')+'</b></div><h3>'+esc(x.name)+'</h3><p>'+esc(x.desc)+'</p><small>'+esc(x.stock||'Pengingat')+' · data contoh 14.02 WIB</small><p><b>Kenapa dipilih:</b> '+esc(x.why||'Bagian dari rencana perjalanan.')+'</p>'+(x.provider==='wisata'?button('Ganti pilihan','swap',x.id,true):'')+(s.undo?.old.id===x.id?button('Urungkan','undo','',true):''))).join('')+'</div><aside>'+summary(sum.total,rows(Object.keys(labels).map(p=>[labels[p],s.scope[p]?rup(sum.lines[p]||0):'Tidak dipesan']).concat([['Biaya layanan',rup(sum.feeAdded)]]))+'<progress max="'+Math.max(s.budget,1)+'" value="'+sum.total+'"></progress><p>'+ (s.budget>=sum.total?'Sisa anggaran ':'Lewat anggaran ')+rup(Math.abs(s.budget-sum.total))+'</p>'+button(left?'Pesan & bayar semua sekaligus':'Simpan rencana saja',left?'checkout-custom':'save-demo'))+panel('<h3>Rute Hari '+s.day+'</h3><svg class="route-map" viewBox="0 0 240 130" role="img" aria-label="Ilustrasi rute, bukan peta nyata"><path d="M40 30 L170 48 L85 98 L200 110" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/>'+[[40,30],[170,48],[85,98],[200,110]].map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="11" fill="currentColor"/><text x="'+x+'" y="'+(y+4)+'" fill="white" text-anchor="middle" font-size="11">'+(i+1)+'</text>').join('')+'</svg><small>Ilustrasi. Jarak dan waktu tetap tercantum dalam daftar.</small>')+'</aside></div>';
}
function packagePrice(p){if(p.id!=='heritage')return p.price+[0,40000,-110000][s.pkgHotel];return (s.pkgDate>=22?3490000:[4,5,6,11,12,13,18,19,20].includes(s.pkgDate)?2890000:2650000)+[0,40000,-110000][s.pkgHotel]}
function packagePage(p){
 const datesBlocked=d=>[25,26,30,31].includes(d)||(p.id==='pantai'&&d<19);
 const cells=Array.from({length:31},(_,i)=>i+1).map(d=>'<button class="calendar-cell '+([19,20].includes(d)?'warn':'')+'" data-action="pkg-date" data-value="'+d+'" aria-pressed="'+(s.pkgDate===d)+'" aria-label="Tanggal '+d+' Desember'+(datesBlocked(d)?' tidak tersedia':'')+'" '+(datesBlocked(d)?'disabled':'')+'>'+d+'<small>'+(datesBlocked(d)?'Penuh':p.id==='heritage'?(d>=22?'3,49jt':[4,5,6,11,12,13,18,19,20].includes(d)?'2,89jt':'2,65jt'):(p.price/1000000).toFixed(2).replace('.',',')+'jt')+'</small></button>').join('');
 return link('← Semua paket','susun/paket')+'<h1>'+p.name+'</h1><p>'+p.days+' hari '+(p.days-1)+' malam · '+p.people+' orang</p><div class="chips"><span class="tag transport">Transportasi · Tetap</span><span class="tag wisata">Wisata · Tetap</span><span class="tag hotel">Hotel · Dapat ditukar</span></div><div class="two"><div>'+tabs(p.days,s.pkgDay,'pkg-day')+p.activities[s.pkgDay-1].map(x=>panel(badge('wisata')+' <span class="tag">Tetap</span><h3>'+esc(x)+'</h3>')).join('')+(s.pkgDay===1?panel(badge('hotel')+' <span class="tag">Dapat ditukar</span><h3>'+['Harper Malioboro','Hotel Sekar Malioboro','Griya Kota Malioboro'][s.pkgHotel]+'</h3>'+[0,1,2].map((i)=>button(['Hotel utama','Hotel Sekar +Rp40.000','Griya hemat Rp110.000'][i],'pkg-hotel',i,true,i===s.pkgHotel||([19,20].includes(s.pkgDate)&&i===0))).join('')):'')+panel('<h3>Termasuk / Tidak termasuk</h3><p>Hotel, kendaraan dan tiket sesuai paket contoh. Tidak termasuk makan, tip, dan pengeluaran pribadi.</p><small>Pembatalan dan jadwal ulang (contoh kebijakan).</small>')+'</div><aside>'+panel('<h2>Desember 2026</h2><div class="calendar">'+['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>'<small>'+x+'</small>').join('')+'<span></span>'+cells+'</div><p>Putih: tersedia · kuning: usulan pengganti · abu: penuh</p><p>Berangkat '+s.pkgDate+' Des · pulang '+(s.pkgDate+p.days-1)+' Des</p>'+([19,20].includes(s.pkgDate)?status(s.pkgApproved?'Hotel pengganti disetujui.':'Hotel utama penuh. Setujui hotel pengganti sebelum memesan.','warn'):'')+(!s.pkgApproved&&[19,20].includes(s.pkgDate)?button('Setujui hotel pengganti','pkg-approve','',true):'')+'<div class="big">'+rup(packagePrice(p))+'</div><small>Termasuk biaya layanan dan pajak (contoh).</small>'+button('Pesan paket ini','checkout-package',p.id,false,[19,20].includes(s.pkgDate)&&!s.pkgApproved)+status('Belum ditahan. Data contoh PDF.'),'sticky')+'</aside></div>';
}
function single(kind){
 const h=kind==='hotel',list=h?hotels:vehicles,f=s.filters;
 let visible=list.map((x,i)=>({x,i})).filter(({x})=>h?(f.area==='Semua'||x[1]===f.area)&&(f.price==='Semua'||x[2]<=Number(f.price))&&f.facility.every(y=>x[5].includes(y)):(f.type==='Semua'||x[1]===f.type)&&(f.driver==='Semua'||x[2]===f.driver)&&(f.trans==='Semua'||x[3]===f.trans));
 if(h)visible.sort((a,b)=>f.sort==='Terdekat'?a.x[6]-b.x[6]:a.x[2]-b.x[2]);
 const chosen=h?s.hotel:s.car, data=chosen===null?null:list[chosen],unit=h?nights():nights()+1,price=data?(h?data[2]:data[4])*unit:0;
 return link('← Kembali ke awal','susun')+'<h1>Pesan '+(h?'hotel':'kendaraan')+' saja</h1><p>'+esc(dates())+'</p><div class="two"><div>'+panel('<div class="fields">'+(h?select('Area','area',['Semua','Malioboro','Taman Sari','Prambanan','Sleman'],f.area)+select('Harga per malam (Rp)','price',['Semua','350000','450000','800000'],f.price)+select('Urutkan','sort',['Termurah','Terdekat'],f.sort):select('Jenis','type',['Semua','Motor','Mobil'],f.type)+select('Cara sewa','driver',['Semua','Lepas kunci','Dengan sopir'],f.driver)+select('Transmisi','trans',['Semua','Matic','Manual'],f.trans)+select('Titik serah terima','pickup',['Stasiun Tugu','Bandara YIA','Hotel Anda'],f.pickup))+'</div>'+(h?'<div class="chips">'+['Sarapan','Kolam renang','Kursi roda'].map(x=>toggle(x,'facility',x,f.facility.includes(x))).join('')+'</div>':''))+'<p>'+visible.length+' '+(h?'hotel':'kendaraan')+' cocok · data contoh Sistem '+labels[kind]+' 14.02 WIB</p>'+(!visible.length?status(!h&&f.type==='Motor'&&f.driver==='Dengan sopir'?'Motor tidak tersedia dengan sopir. Ubah filter.':'Tidak ada hasil. Lepas salah satu filter.')+button('Reset filter','reset-filter',kind,true):visible.map(({x,i})=>panel('<div class="item-top">'+badge(kind)+'<strong>'+rup(h?x[2]:x[4])+(h?' / malam':' / hari')+'</strong></div><h3>'+x[0]+'</h3><p>'+(h?'Bintang '+x[4]+' · '+x[1]+' · '+x[5]+' · '+x[6]+' km':x[1]+' · '+x[2]+' · '+x[3]+' · '+x[7])+'</p><p>Sisa '+(h?x[3]+' kamar':x[5]+' unit')+' · total '+rup((h?x[2]:x[4])*unit)+'</p>'+(!h?'<small>Deposit '+rup(x[6])+' · '+(x[2]==='Lepas kunci'?'SIM berlaku diperlukan':'Sopir termasuk')+'</small>':'')+button(chosen===i?'✓ Dipilih':'Pilih '+(h?'hotel':'kendaraan')+' ini',h?'hotel-pick':'car-pick',i,chosen===i)+(h?toggle('Bandingkan','compare',i,s.compare.includes(i)):''))).join(''))+(h&&s.compare.length>=2?panel('<h3>Perbandingan hotel</h3><div class="table-scroll"><table><thead><tr><th>Hotel</th><th>Harga/malam</th><th>Area</th><th>Fasilitas</th><th>Stok</th></tr></thead><tbody>'+s.compare.map(i=>'<tr><th>'+hotels[i][0]+'</th><td>'+rup(hotels[i][2])+'</td><td>'+hotels[i][1]+'</td><td>'+hotels[i][5]+'</td><td>'+hotels[i][3]+'</td></tr>').join('')+'</tbody></table></div>'):'')+'</div><aside>'+summary(data?price+40000:0,data?rows([[data[0],rup(price)],['Biaya layanan',rup(40000)]])+button('Lanjut ke pembayaran','checkout-single',kind):'<p>Pilih satu '+(h?'hotel':'kendaraan')+' untuk melihat ringkasan.</p>')+panel(h?link('Mau sekalian kendaraan?','kendaraan'):link('Perlu penginapan juga?','hotel'))+'</aside></div>';
}
function checkout(){
 if(!s.checkout)return status('Belum ada pesanan contoh. Susun rencana terlebih dahulu.')+link('Kembali','susun');
 const c=s.checkout,groups=Object.keys(labels).filter(p=>c.items.some(x=>x.provider===p));
 return link('← Kembali ke pilihan',c.back)+'<h1>Tinjau dan bayar</h1><p>1 Tinjau pesanan · 2 Bayar sekali · 3 Terima semua voucher</p><div class="two"><div>'+panel('<h2>Data tamu</h2><p>Dewi Lestari · dewi@contoh.id · +62 812 0000 0000</p><small>Identitas contoh; tidak ada pengumpulan data pribadi.</small>')+panel('<h2>Rincian per penyedia</h2>'+groups.map(p=>'<h3>'+badge(p)+' Sistem '+labels[p]+'</h3>'+rows(c.items.filter(x=>x.provider===p).map(x=>[x.name,c.inclusive?'Termasuk paket':rup(x.price)]))+'<small>Kebijakan pembatalan mengikuti penyedia (contoh kebijakan).</small>').join('')+rows([['Biaya layanan',c.inclusive?'Termasuk harga paket':rup(c.fee)]]))+panel('<h2>Metode pembayaran (simulasi)</h2>'+['QRIS','E-wallet','Virtual Account bank','Kartu kredit atau debit'].map(x=>'<label class="option"><input type="radio" name="payment" data-field="method" value="'+x+'" '+(s.method===x?'checked':'')+'>'+x+'</label>').join(''))+panel('<h2>Persetujuan</h2><label class="option"><input type="checkbox" data-field="consent" '+(s.consent?'checked':'')+'>Wajib: persetujuan contoh untuk Sistem '+esc(groups.map(p=>labels[p]).join(', '))+'. Tidak ada data dikirim.</label><label class="option"><input type="checkbox" data-field="promo" '+(s.promo?'checked':'')+'>Opsional: kabar paket dan promo (simulasi).</label>')+'</div><aside>'+panel('<h2>Total, pajak sudah termasuk (contoh)</h2><div class="big">'+rup(c.total)+'</div><p>Satu pembayaran, voucher masing-masing penyedia. Tidak ada pembayaran nyata.</p><p id="holdStatus" role="status">'+(s.hold?'Hold simulasi aktif':'Belum ditahan')+'</p>'+(s.hold?button('Konfirmasi pembayaran simulasi','pay-confirm'):button('Bayar '+rup(c.total)+' dengan '+s.method+' (simulasi)','pay-start','',false,!s.consent))+(s.hold?button('Batalkan simulasi hold','pay-cancel','',true):''),'sticky')+'</aside></div>';
}
function orderPage(){
 const o=s.order;if(!o)return status('Belum ada pesanan simulasi.')+link('Susun rencana','susun');
 const pending=o.items.some(x=>x.state==='FAILED');
 return '<p>Pesanan ORD-991 · contoh</p><h1>Pembayaran simulasi diterima</h1><p>'+rup(o.total)+' · '+s.method+' · 14.41 WIB (contoh)</p><div class="two"><div>'+ (pending?status('Perlu tindakan Anda. Kamar hotel penuh dalam skenario simulasi; komponen lain tetap aman.','warn'):'')+panel('<h2>Status tiap penyedia</h2>'+o.items.map(x=>'<div class="item-top">'+badge(x.provider)+' <span>'+esc(x.name)+'</span><b>'+({FAILED:'Perlu tindakan',CONFIRMED:'Terkonfirmasi (contoh)',REFUNDED:'Refund simulasi',REPLACED:'Diganti (contoh)'}[x.state]||x.state)+'</b></div>').join(''))+(pending?panel('<h2>Pilih kamar pengganti</h2><p>Contoh alternatif, tidak ada kamar sungguhan yang ditahan.</p>'+button('Hotel Sekar · tambah Rp30.000','replace-hotel','1')+button('Griya Kota · hemat Rp60.000','replace-hotel','2',true)+button('Batalkan kamar, refund Rp850.000 (simulasi)','refund-hotel','',true)):'')+button('Lihat bukti pesanan','go','voucher',false,pending)+button('Ulangi simulasi','reset','',true)+'</div><aside>'+panel('<h2>Riwayat pesanan</h2>'+s.log.map(x=>'<p>'+esc(x)+'</p>').join(''))+'</aside></div>';
}
function voucher(){
 if(!s.order)return status('Belum ada voucher simulasi.')+link('Kembali','susun');
 const items=s.order.items.filter(x=>['CONFIRMED','REPLACED'].includes(x.state)),groups=Object.keys(labels).filter(p=>items.some(x=>x.provider===p));
 return link('← Kembali ke pesanan','pesanan')+'<h1>Bukti pesanan</h1>'+status(items.length+' komponen terbit dalam simulasi. Kode contoh bukan QR resmi.','success')+'<div class="two">'+groups.map(p=>{const list=items.filter(x=>x.provider===p),t=list[Math.min(s.ticket,list.length-1)],code=({hotel:'HTL-',transport:'TRX-',wisata:'WSA-'}[p])+(1201+Math.min(s.ticket,list.length-1));return panel(badge(p)+' <span class="tag">Terbit (contoh)</span><h3>'+esc(t.name)+'</h3>'+(p==='wisata'?list.map((x,i)=>toggle(x.name,'ticket',i,s.ticket===i)).join(''):'')+'<div class="voucher-code" aria-label="Kode voucher contoh">'+code+'</div><small>Diterbitkan oleh Sistem '+labels[p]+' dalam skenario PDF · tidak dapat dipindai.</small>')}).join('')+'</div>'+panel('<h3>Perubahan jadwal</h3><p>Simulasikan kabar H-1. Tidak ada notifikasi nyata atau penyimpanan offline.</p>'+button('Simulasikan kabar H-1','go','perubahan',false,!items.some(x=>x.id==='breksi'))); 
}
function changes(){
 if(!s.order||!s.order.items.some(x=>x.id==='breksi'))return status('Skenario perubahan hanya untuk pesanan yang memuat Tebing Breksi.')+link('Kembali','voucher');
 return link('← Kembali ke pesanan','voucher')+'<h1>Ada perubahan di Hari 2</h1>'+status('Simulasi: Tebing Breksi ditutup sementara. Pengganti membutuhkan persetujuan.','warn')+'<div class="two"><div>'+panel('<h2>Yang berubah di Hari 2</h2><p>Candi Prambanan · Tetap</p><p>Tebing Breksi · '+(s.change==='accepted'?'Diganti':'Ditutup')+'</p><p>Candi Ratu Boko · '+(s.change==='accepted'?'Disetujui (contoh)':'Usulan')+' · tambah Rp130.000</p><p>Kembali ke hotel · Tetap</p>'+button('Terima pengganti','change','accepted',false,s.change==='accepted')+button('Pertahankan rencana asli','change','kept',true)+button('Urungkan keputusan','change','pending',true))+'</div><aside>'+panel('<h3>Perubahan kecil: otomatis</h3><p>Pengembalian motor 14 Des '+(s.smallUndo?'11.00 (diurungkan)':'11.00 → 11.15')+'</p>'+button(s.smallUndo?'Terapkan kembali':'Urungkan','small','',true)+'<h3>Ganti tempat: butuh persetujuan</h3><p>Tidak ada perubahan diam-diam. Semua perubahan adalah simulasi.</p>')+panel('<h3>Riwayat kabar</h3>'+s.log.map(x=>'<p>'+esc(x)+'</p>').join(''))+'</aside></div>';
}
const addonData=[['wisata','Museum Sonobudoyo',20000,60],['wisata','Keraton Yogyakarta',30000,120],['wisata','Taman Sari Water Castle',30000,85],['wisata','Gembira Loka Zoo',120000,300],['transport','Honda Beat / Scoopy',210000,8],['transport','Yamaha NMAX 155',270000,5],['transport','Toyota Avanza / Xenia',900000,3]];
function hotelSystem(){
 const total=850000+s.addons.reduce((n,i)=>n+addonData[i][2],0);
 return '<h1>Selesaikan reservasi kamar</h1><p>Harper Malioboro · Deluxe · 12–14 Des 2026 · 2 tamu</p>'+status('Ini contoh halaman Sistem Hotel, bukan Itinerary. Add-on satuan tanpa menyusun jadwal.','warn')+'<div class="two"><div>'+panel('<h2>Data tamu</h2><p>Dewi Lestari · dewi@contoh.id (contoh)</p>')+panel('<h2>Lengkapi perjalanan Anda · opsional</h2>'+['wisata','transport'].map(p=>'<h3>'+badge(p)+'</h3>'+addonData.map((a,i)=>a[0]===p?'<label class="option"><input type="checkbox" data-addon="'+i+'" '+(s.addons.includes(i)?'checked':'')+'><span>'+a[1]+'<small>Disediakan Sistem '+labels[p]+' · sisa '+a[3]+' · contoh 14.02 WIB</small></span><strong>'+rup(a[2])+'</strong></label>':'').join('')).join('')+'<p>Data yang dibagikan dalam sistem nyata: tanggal dan area hotel; nama hanya setelah persetujuan. Demo ini tidak mengirim data.</p><div class="actions">'+button('Lewati, lanjut bayar kamar','hotel-addon','skip',true)+button('Lanjut dengan '+s.addons.length+' item','hotel-addon','selected',true,!s.addons.length)+'</div>')+'</div><aside>'+summary(total,rows([['Kamar Deluxe',rup(850000)]].concat(s.addons.map(i=>[addonData[i][1],rup(addonData[i][2])]))))+'</aside></div>';
}
function setCheckout(c){s.checkout=c;s.consent=false;s.promo=false;s.hold=null;s.method='QRIS';go('bayar')}
function render(){
 clearInterval(timer);timer=null;const route=location.hash.slice(2)||'susun',p=packages.find(p=>'paket/'+p.id===route);
 if(p&&s.pkg!==p.id){s.pkg=p.id;s.pkgDay=1;s.pkgDate=p.id==='pantai'?19:12;s.pkgHotel=p.id==='pantai'?1:0;s.pkgApproved=false;}
 document.body.classList.toggle('hotel-system',route==='hotel-system');
 const header=document.getElementById('demoHeader');header.querySelector('strong').textContent=route==='hotel-system'?'Harper Malioboro':'Itinerary Jogja';header.querySelector('.nav>span').textContent=s.order?'Dewi Lestari (contoh)':'Tamu · login nanti saja';
 main.innerHTML=route==='susun'||route==='susun/paket'?home():route==='rencana'?itinerary():p?packagePage(p):route==='hotel'?single('hotel'):route==='kendaraan'?single('transport'):route==='bayar'?checkout():route==='pesanan'?orderPage():route==='voucher'?voucher():route==='perubahan'?changes():route==='hotel-system'?hotelSystem():status('Layar tidak ditemukan.')+link('Kembali','susun');
 if(route==='susun/paket')document.getElementById('demoPackages')?.scrollIntoView();
 if(route==='bayar'&&s.hold){const tick=()=>{const left=Math.max(0,Math.ceil((s.hold-Date.now())/1000));const node=document.getElementById('holdStatus');if(node)node.textContent='Hold simulasi: '+String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');if(!left){s.hold=null;render()}};tick();timer=setInterval(tick,1000)}
}
main.addEventListener('change',e=>{
 const t=e.target,key=t.dataset.field;if(t.dataset.addon!==undefined){const i=Number(t.dataset.addon);s.addons=t.checked?[...s.addons,i]:s.addons.filter(n=>n!==i);render();return}
 if(!key)return;
 if(['area','price','sort','type','driver','trans','pickup'].includes(key)){s.filters[key]=t.value;s.hotel=null;s.car=null;s.compare=[]}
 else if(['consent','promo'].includes(key))s[key]=t.checked;
 else if(['adults','children','budget'].includes(key)){const n=Number(t.value);if(Number.isFinite(n))s[key]=Math.max(key==='adults'?1:0,n)}
 else s[key]=t.value;
 if(['start','end'].includes(key)&&(!s.start||!s.end)){s.start='2026-12-12';s.end='2026-12-14'}
 if(['start','end'].includes(key)&&s.end<=s.start){const d=new Date(s.start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+2);s.end=d.toISOString().slice(0,10)}
 render();
});
main.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,v=b.dataset.value,n=Number(v);
 if(a==='go'){go(v);return}
 if(a==='scope')s.scope=rules.scope({...s.scope,[v]:!s.scope[v]});
 if(a==='interest')s.interests=s.interests.includes(v)?s.interests.filter(x=>x!==v):[...s.interests,v];
 if(a==='day')s.day=n;
 if(a==='pkg-day')s.pkgDay=n;
 if(a==='package'){s.pkg=v;s.pkgDay=1;s.pkgDate=v==='pantai'?19:12;s.pkgHotel=0;s.pkgApproved=false;if(v==='pantai')s.pkgHotel=1;go('paket/'+v);return}
 if(a==='pkg-date'){s.pkgDate=n;s.pkgHotel=[19,20].includes(n)?1:0;s.pkgApproved=false}
 if(a==='pkg-hotel'){s.pkgHotel=n;s.pkgApproved=true}
 if(a==='pkg-approve')s.pkgApproved=true;
 if(a==='swap'){const i=s.items.findIndex(x=>x.id===v);if(i>=0){s.undo={index:i,old:{...s.items[i]}};s.items[i]={...s.items[i],name:'Museum Sonobudoyo (alternatif contoh)',price:20000,why:'Alternatif contoh, dipilih oleh Anda.'}}}
 if(a==='undo'&&s.undo){s.items[s.undo.index]=s.undo.old;s.undo=null}
 if(a==='save-demo'){alert('Rencana simulasi tetap tersedia selama halaman ini terbuka. Tidak disimpan ke server.');return}
 if(a==='facility'){s.filters.facility=s.filters.facility.includes(v)?s.filters.facility.filter(x=>x!==v):[...s.filters.facility,v];s.hotel=null;s.compare=[]}
 if(a==='reset-filter'){s.filters=initial().filters;s.hotel=null;s.car=null;s.compare=[]}
 if(a==='hotel-pick')s.hotel=n;
 if(a==='car-pick')s.car=n;
 if(a==='compare')s.compare=s.compare.includes(n)?s.compare.filter(i=>i!==n):s.compare.length<3?[...s.compare,n]:s.compare;
 if(a==='checkout-custom'){const sum=customTotal();setCheckout({kind:'custom',back:'rencana',items:selectedItems().map(x=>({...x})),total:sum.total,fee:sum.feeAdded});return}
 if(a==='checkout-single'){const h=v==='hotel',x=h?hotels[s.hotel]:vehicles[s.car];if(!x)return;const price=(h?x[2]:x[4])*(h?nights():nights()+1);setCheckout({kind:v,back:h?'hotel':'kendaraan',items:[{provider:v,name:x[0],price}],total:price+40000,fee:40000});return}
 if(a==='checkout-package'){const p=packages.find(x=>x.id===v);if(!p||([19,20].includes(s.pkgDate)&&!s.pkgApproved))return;const total=packagePrice(p);setCheckout({kind:'package',back:'paket/'+v,items:[{provider:'hotel',name:['Harper Malioboro','Hotel Sekar Malioboro','Griya Kota Malioboro'][s.pkgHotel]+' · paket '+p.name,price:0},{provider:'transport',name:'Kendaraan paket '+p.name,price:0},{provider:'wisata',name:p.summary,price:0}],total,fee:0,inclusive:true});return}
 if(a==='hotel-addon'){const items=[{provider:'hotel',name:'Kamar Deluxe',price:850000},...(v==='skip'?[]:s.addons.map(i=>({provider:addonData[i][0],name:addonData[i][1],price:addonData[i][2]})))];setCheckout({kind:'addon',back:'hotel-system',items,total:items.reduce((sum,x)=>sum+x.price,0),fee:0});return}
 if(a==='pay-start'&&s.consent){s.hold=Date.now()+900000}
 if(a==='pay-cancel')s.hold=null;
 if(a==='pay-confirm'&&s.consent&&s.hold&&s.hold>Date.now()){const c=s.checkout,fail=c.kind==='custom'&&c.items.some(x=>x.provider==='hotel')&&c.items.some(x=>x.provider!=='hotel');s.order={total:c.total,items:c.items.map(x=>({...x,state:fail&&x.provider==='hotel'?'FAILED':'CONFIRMED'}))};s.log=['14.41 · Pembayaran simulasi diterima','14.42 · Status tiap penyedia diperbarui (contoh)'];s.hold=null;go(fail?'pesanan':'voucher');return}
 if(a==='replace-hotel'||a==='refund-hotel'){const target=s.order?.items.find(x=>x.provider==='hotel'&&x.state==='FAILED');if(target){if(a==='replace-hotel'){target.state='REPLACED';target.name=hotels[n===1?4:2][0];s.order.total+=n===1?30000:-60000;s.log.push('14.43 · Pengganti hotel disetujui (simulasi)')}else{target.state='REFUNDED';s.order.total-=target.price;s.log.push('14.43 · Refund hotel disimulasikan; layanan lain tetap aman')}}}
 if(a==='ticket')s.ticket=n;
 if(a==='change'){const target=s.order?.items.find(x=>x.id==='breksi');if(target){if(v==='accepted'&&s.change!=='accepted'){s.order.total+=130000;target.name='Candi Ratu Boko (pengganti contoh)';target.state='REPLACED'}else if(v!=='accepted'&&s.change==='accepted'){s.order.total-=130000;target.name='Tebing Breksi';target.state='CONFIRMED'}}s.change=v;s.log.push('17.42 · Keputusan pengganti: '+({accepted:'Terima',kept:'Pertahankan',pending:'Urungkan'}[v]))}
 if(a==='small'){s.smallUndo=!s.smallUndo;s.log.push('Perubahan waktu motor '+(s.smallUndo?'diurungkan':'diterapkan kembali')+' (contoh)')}
 if(a==='reset'){s=initial();go('susun');return}
 render();
});
window.addEventListener('hashchange',()=>{render();if(location.hash!=='#/susun/paket'){window.scrollTo(0,0);main.focus({preventScroll:true})}});
render();
})();
