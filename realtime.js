// realtime.js — pembaruan otomatis tampilan. Memakai Supabase Realtime bila sudah aktif,
// ditambah penyegaran berkala sebagai cadangan.
function pantauPerubahan(tabel, aksi, jedaMs) {
    let timer = null;
    const jalan = () => { clearTimeout(timer); timer = setTimeout(aksi, 400); };
    try {
        supabaseClient.channel('pantau-' + tabel + '-' + Math.random().toString(36).slice(2))
            .on('postgres_changes', { event: '*', schema: 'public', table: tabel }, jalan).subscribe();
    } catch (e) { /* realtime belum aktif; cadangan di bawah tetap berjalan */ }
    setInterval(aksi, jedaMs || 60000);
}
