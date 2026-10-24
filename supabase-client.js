// supabase-client.js
// Koneksi ke Supabase, dipakai di semua halaman

// Ambil dari Supabase > Project Settings > API
const SUPABASE_URL = "https://aryyuahrqippybrbungy.supabase.co"; // contoh: https://aryyuahrqippybrbungy.supabase.co
const SUPABASE_ANON_KEY = "sb_publishable_uUHgjvklJQJTm1iTwg8ebA_HDkyWd-I";

// supabase-js dimuat lewat <script> CDN di tiap file HTML sebelum file ini,
// sehingga variabel global "supabase" sudah tersedia di sini.
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
