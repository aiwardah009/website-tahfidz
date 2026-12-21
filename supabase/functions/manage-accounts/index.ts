import { createClient } from "npm:@supabase/supabase-js@2";
import bcrypt from "npm:bcryptjs@2.4.3";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Role = "Admin" | "Ustadz" | "Santri";
type AccountTable = "ustadz" | "santri";

type LegacyAccount = {
  id: number;
  nama: string;
  username: string | null;
  password: string | null;
  level?: "Admin" | "Ustadz";
  status?: string | null;
};

type LegacyAccountRecord = {
  table: AccountTable;
  row: LegacyAccount;
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizedUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const username = value.trim();
  return /^[A-Za-z0-9_.-]{3,50}$/.test(username) ? username : null;
}

function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 6 && value.length <= 128;
}

// Simpan nomor WA hanya berisi angka (cocok dengan VARCHAR(15) + CHECK di migration_v10)
function normalPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  return digits || null;
}

function validPhone(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const phone = value.trim();
  if (!phone) return true;
  const digits = phone.replace(/\D/g, "").length;
  return /^\+?[0-9\s()-]+$/.test(phone) && digits >= 8 && digits <= 15;
}

async function authEmail(role: Role, username: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${role.toLowerCase()}:${username.toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `u-${hex.slice(0, 48)}@accounts.tahfidz.invalid`;
}

async function usernameHash(username: string): Promise<string> {
  const bytes = new TextEncoder().encode(username.toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function profileMetadata(role: Role, name: string, santriId: number | null, ustadzId: number | null) {
  return {
    app_role: role,
    display_name: name,
    santri_id: santriId,
    ustadz_id: ustadzId,
  };
}

async function loadLegacyAccounts(username: string): Promise<LegacyAccountRecord[]> {
  const [ustadz, santri] = await Promise.all([
    adminClient.from("ustadz").select("id,nama,username,password,level").eq("username", username).limit(2),
    adminClient.from("santri").select("id,nama,username,password,status").eq("username", username).limit(2),
  ]);
  if (ustadz.error) throw ustadz.error;
  if (santri.error) throw santri.error;
  return [
    ...(ustadz.data || []).map((row) => ({ table: "ustadz" as const, row: row as LegacyAccount })),
    ...(santri.data || []).map((row) => ({ table: "santri" as const, row: row as LegacyAccount })),
  ];
}

async function createAuthAccount(
  role: Role,
  username: string,
  password: string,
  name: string,
  santriId: number | null,
  ustadzId: number | null,
) {
  const email = await authEmail(role, username);
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
    app_metadata: profileMetadata(role, name, santriId, ustadzId),
  });
  if (error) throw error;

  const { error: profileError } = await adminClient.from("app_profiles").insert({
    user_id: data.user.id,
    username,
    auth_email: email,
    app_role: role,
    santri_id: santriId,
    ustadz_id: ustadzId,
  });
  if (profileError) {
    const { error: cleanupError } = await adminClient.auth.admin.deleteUser(data.user.id);
    if (cleanupError) {
      throw new Error(`Profile creation failed (${profileError.message}); Auth rollback failed (${cleanupError.message}).`);
    }
    throw profileError;
  }

  return { email };
}

// Santri hanya boleh masuk bila statusnya Aktif.
async function santriAktif(santriId: number): Promise<boolean> {
  const { data, error } = await adminClient.from("santri").select("status").eq("id", santriId).maybeSingle();
  if (error) throw error;
  return !!data && data.status === "Aktif";
}

// Mengeluarkan semua sesi login sebuah akun (dipakai saat reset kata sandi atau akun dinonaktifkan).
async function cabutSesi(userId: string) {
  const { error } = await adminClient.rpc("revoke_user_sessions", { p_user_id: userId });
  if (error) throw error;
}

async function migrateLegacyLogin(username: string, password: string) {
  const { data: existingProfiles, error: existingProfilesError } = await adminClient
    .from("app_profiles")
    .select("auth_email,is_active,app_role,santri_id")
    .eq("username", username)
    .order("app_role");
  if (existingProfilesError) throw existingProfilesError;
  if (existingProfiles && existingProfiles.length) {
    const activeProfiles: NonNullable<typeof existingProfiles> = [];
    for (const profile of existingProfiles) {
      if (!profile.is_active) continue;
      if (profile.santri_id && !await santriAktif(profile.santri_id)) continue;
      activeProfiles.push(profile);
    }
    activeProfiles.sort((a, b) => Number(a.app_role === "Santri") - Number(b.app_role === "Santri"));
    if (!activeProfiles.length) return json(403, { error: "Akun dinonaktifkan. Hubungi Admin." });
    return json(200, { emails: activeProfiles.map((profile) => profile.auth_email) });
  }

  const legacyAccounts = await loadLegacyAccounts(username);
  if (!legacyAccounts.length) {
    return json(401, { error: "Username atau password salah." });
  }
  if (legacyAccounts.length > 1) {
    return json(409, { error: "Akun ini perlu dibantu Admin sebelum dapat login." });
  }
  const rateLimitKey = await usernameHash(username);
  const { data: attemptAllowed, error: rateLimitError } = await adminClient
    .rpc("reserve_legacy_login_attempt", { p_username_hash: rateLimitKey });
  if (rateLimitError) throw rateLimitError;
  if (!attemptAllowed) {
    return json(429, { error: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." });
  }
  let legacy: LegacyAccountRecord | null = null;
  for (const candidate of legacyAccounts) {
    if (!candidate.row.password) continue;
    try {
      if (await bcrypt.compare(password, candidate.row.password)) {
        legacy = candidate;
        break;
      }
    } catch {
      continue;
    }
  }
  if (!legacy) return json(401, { error: "Username atau password salah." });
  if (legacy.table === "santri" && legacy.row.status !== "Aktif") {
    return json(403, { error: "Akun santri tidak aktif. Hubungi Admin." });
  }

  let role: Role;
  let santriId: number | null = null;
  let ustadzId: number | null = null;
  if (legacy.table === "santri") {
    role = "Santri";
    santriId = legacy.row.id;
  } else {
    const bootstrapAdmins = (Deno.env.get("BOOTSTRAP_ADMIN_USERNAMES") || "")
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean);
    role = legacy.row.level === "Admin" && bootstrapAdmins.includes(username.toLowerCase())
      ? "Admin"
      : "Ustadz";
    ustadzId = legacy.row.id;
  }

  const { email } = await createAuthAccount(
    role,
    username,
    password,
    legacy.row.nama,
    santriId,
    ustadzId,
  );
  const { error: clearRateLimitError } = await adminClient
    .rpc("clear_legacy_login_attempts", { p_username_hash: rateLimitKey });
  if (clearRateLimitError) throw clearRateLimitError;
  const { error: clearLegacyPasswordError } = await adminClient
    .from(legacy.table)
    .update({ password: null })
    .eq("id", legacy.row.id);
  if (clearLegacyPasswordError) throw clearLegacyPasswordError;
  return json(200, { emails: [email] });
}

async function requireAdmin(request: Request) {
  const authorization = request.headers.get("Authorization") || "";
  const accessToken = authorization.replace(/^Bearer\s+/i, "");
  if (!accessToken) return null;

  const { data: authData, error: authError } = await adminClient.auth.getUser(accessToken);
  if (authError || !authData.user) return null;

  const { data: profile, error } = await adminClient
    .from("app_profiles")
    .select("user_id,app_role,is_active,ustadz_id")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || !profile.is_active || profile.app_role !== "Admin") return null;
  return { user: authData.user, profile };
}

async function usernameAvailable(username: string) {
  const [ustadz, santri] = await Promise.all([
    adminClient.from("ustadz").select("id").eq("username", username).maybeSingle(),
    adminClient.from("santri").select("id").eq("username", username).maybeSingle(),
  ]);
  if (ustadz.error) throw ustadz.error;
  if (santri.error) throw santri.error;
  return !ustadz.data && !santri.data;
}

async function createUstadz(body: Record<string, unknown>) {
  const nama = typeof body.nama === "string" ? body.nama.trim() : "";
  const username = normalizedUsername(body.username);
  const password = body.password;
  const role = body.role;
  if (!nama || nama.length > 100 || !username || !validPassword(password)
      || (role !== "Admin" && role !== "Ustadz")) {
    return json(400, { error: "Data akun tidak valid. Username minimal 3 karakter dan password minimal 6 karakter." });
  }
  if (!await usernameAvailable(username)) return json(409, { error: "Username sudah dipakai." });

  const { data: row, error } = await adminClient
    .from("ustadz")
    .insert({ nama, username, password: null, level: role })
    .select("id")
    .single();
  if (error) throw error;
  try {
    await createAuthAccount(role, username, password, nama, null, row.id);
    return json(200, { created: true });
  } catch (error) {
    const { error: cleanupError } = await adminClient.from("ustadz").delete().eq("id", row.id);
    if (cleanupError) {
      throw new Error(`Account creation failed; rollback of ustadz row ${row.id} failed (${cleanupError.message}).`);
    }
    throw error;
  }
}

async function listUstadz() {
  const { data, error } = await adminClient
    .from("ustadz")
    .select("id,nama,username,level,app_profiles(is_active)")
    .order("nama");
  if (error) throw error;
  return json(200, { accounts: data || [] });
}

async function createSantri(body: Record<string, unknown>) {
  const details = body.santri as Record<string, unknown> | undefined;
  const account = body.account as Record<string, unknown> | null | undefined;
  if (!details || typeof details.nama !== "string" || !details.nama.trim() || details.nama.length > 100
      || !["Sore", "Malam"].includes(String(details.kelompok))
      || (details.wa_santri !== undefined && !validPhone(details.wa_santri))
      || (details.wa_wali !== undefined && !validPhone(details.wa_wali))) {
    return json(400, { error: "Data santri tidak valid." });
  }

  const username = account ? normalizedUsername(account.username) : null;
  if (account && (!username || !validPassword(account.password))) {
    return json(400, { error: "Username minimal 3 karakter dan password awal minimal 6 karakter." });
  }
  if (username && !await usernameAvailable(username)) return json(409, { error: "Username sudah dipakai." });

  const { data: row, error } = await adminClient
    .from("santri")
    .insert({
      nama: details.nama.trim(),
      kelompok: details.kelompok,
      kelas: typeof details.kelas === "string" ? details.kelas.trim() : "",
      status: "Aktif",
      username,
      password: null,
      wa_santri: typeof details.wa_santri === "string" ? normalPhone(details.wa_santri) : null,
      wa_wali: typeof details.wa_wali === "string" ? normalPhone(details.wa_wali) : null,
    })
    .select("id")
    .single();
  if (error) throw error;

  if (account && username) {
    try {
      await createAuthAccount(
        "Santri",
        username,
        account.password as string,
        details.nama.trim(),
        row.id,
        null,
      );
      return json(200, { id: row.id });
    } catch (error) {
      const { error: cleanupError } = await adminClient.from("santri").delete().eq("id", row.id);
      if (cleanupError) {
        throw new Error(`Account creation failed; rollback of santri row ${row.id} failed (${cleanupError.message}).`);
      }
      throw error;
    }
  }
  return json(200, { id: row.id });
}

async function updateSantriContact(body: Record<string, unknown>) {
  const id = Number(body.santriId);
  if (!Number.isSafeInteger(id) || id <= 0 ||
      !validPhone(body.wa_santri) || !validPhone(body.wa_wali)) {
    return json(400, { error: "ID santri atau nomor WhatsApp tidak valid." });
  }
  const { error } = await adminClient.from("santri").update({
    wa_santri: normalPhone(body.wa_santri),
    wa_wali: normalPhone(body.wa_wali),
  }).eq("id", id);
  if (error) throw error;
  return json(200, { updated: true });
}

async function resetAccount(body: Record<string, unknown>) {
  const kind = body.accountType;
  const password = body.password;
  if (!["santri", "ustadz"].includes(String(kind)) || !validPassword(password)) {
    return json(400, { error: "Jenis akun, identitas, atau password sementara tidak valid." });
  }

  const table = kind as AccountTable;
  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
  const santriId = Number(body.santriId);
  if (table === "ustadz" && (!/^\d+$/.test(identifier) || !Number.isSafeInteger(Number(identifier)) || Number(identifier) <= 0)) {
    return json(400, { error: "ID akun tidak valid." });
  }
  if (table === "santri" && (!Number.isSafeInteger(santriId) || santriId <= 0)) {
    return json(400, { error: "ID santri tidak valid." });
  }
  const query = table === "santri"
    ? adminClient.from("santri").select("id,nama,username").eq("id", santriId)
    : adminClient.from("ustadz").select("id,nama,username,level").eq("id", Number(identifier));
  const { data: legacy, error } = await query.maybeSingle();
  if (error) throw error;
  if (!legacy || !legacy.username) return json(404, { error: "Akun tidak ditemukan atau belum memiliki username." });

  const { data: profile, error: profileError } = await adminClient
    .from("app_profiles")
    .select("user_id,auth_email,app_role,santri_id,ustadz_id,is_active")
    .eq(table === "santri" ? "santri_id" : "ustadz_id", legacy.id)
    .maybeSingle();
  if (profileError) throw profileError;

  if (profile) {
    const { error: updateError } = await adminClient.auth.admin.updateUserById(profile.user_id, {
      password,
      app_metadata: profileMetadata(profile.app_role as Role, legacy.nama, profile.santri_id, profile.ustadz_id),
    });
    if (updateError) throw updateError;
    await cabutSesi(profile.user_id); // sesi lama di perangkat lain ikut berakhir
    return json(200, { reset: true });
  }

  const role: Role = table === "santri"
    ? "Santri"
    : legacy.level === "Admin" &&
        (Deno.env.get("BOOTSTRAP_ADMIN_USERNAMES") || "")
          .split(",").map((name) => name.trim().toLowerCase()).includes(legacy.username.toLowerCase())
      ? "Admin"
      : "Ustadz";
  await createAuthAccount(
    role,
    legacy.username,
    password,
    legacy.nama,
    table === "santri" ? legacy.id : null,
    table === "ustadz" ? legacy.id : null,
  );
  const { error: clearPasswordError } = await adminClient.from(table).update({ password: null }).eq("id", legacy.id);
  if (clearPasswordError) throw clearPasswordError;
  return json(200, { reset: true });
}

async function disableUstadz(body: Record<string, unknown>, adminId: number | null) {
  const id = Number(body.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: "ID akun tidak valid." });
  if (id === adminId) return json(400, { error: "Tidak bisa menonaktifkan akun sendiri." });

  const { data: profile, error } = await adminClient
    .from("app_profiles")
    .select("user_id,is_active")
    .eq("ustadz_id", id)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return json(409, { error: "Akun harus login/migrasi terlebih dahulu sebelum dapat dinonaktifkan." });

  const { error: banError } = await adminClient.auth.admin.updateUserById(profile.user_id, {
    ban_duration: "876000h",
  });
  if (banError) throw banError;
  const { error: updateError } = await adminClient
    .from("app_profiles")
    .update({ is_active: false })
    .eq("user_id", profile.user_id);
  if (updateError) throw updateError;
  await cabutSesi(profile.user_id);
  return json(200, { disabled: true });
}

async function enableUstadz(body: Record<string, unknown>) {
  const id = Number(body.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: "ID akun tidak valid." });

  const { data: profile, error } = await adminClient
    .from("app_profiles")
    .select("user_id,is_active")
    .eq("ustadz_id", id)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return json(409, { error: "Akun ini belum pernah login/migrasi, tidak ada yang perlu diaktifkan." });

  const { error: unbanError } = await adminClient.auth.admin.updateUserById(profile.user_id, {
    ban_duration: "none",
  });
  if (unbanError) throw unbanError;
  const { error: updateError } = await adminClient
    .from("app_profiles")
    .update({ is_active: true })
    .eq("user_id", profile.user_id);
  if (updateError) throw updateError;
  return json(200, { enabled: true });
}

// Mencatat tindakan Admin ke jejak_audit (tidak pernah menyimpan password). Bila tabelnya belum dipasang
// (migration_v20), pencatatan dilewati agar fungsi utama tetap berjalan.
async function catatAudit(admin: { user: { id: string }; profile: { ustadz_id: number | null } }, aksi: string, body: Record<string, unknown>) {
  try {
    const ringkas: Record<string, unknown> = {};
    for (const k of ["nama", "username", "role", "kelompok", "kelas", "accountType", "identifier", "id"]) {
      if (body[k] !== undefined) ringkas[k] = body[k];
    }
    const idBaris = Number(body.id);
    const { data: pelaku } = admin.profile.ustadz_id
      ? await adminClient.from("ustadz").select("nama").eq("id", admin.profile.ustadz_id).maybeSingle()
      : { data: null };
    await adminClient.from("jejak_audit").insert({
      tabel: "akun",
      id_baris: Number.isSafeInteger(idBaris) && idBaris > 0 ? idBaris : null,
      aksi,
      data_baru: ringkas,
      oleh_user: admin.user.id,
      oleh_ustadz_id: admin.profile.ustadz_id,
      oleh_nama: pelaku ? pelaku.nama : null,
    });
  } catch (err) {
    console.error("catatAudit dilewati:", err);
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });

  try {
    const body = await request.json() as Record<string, unknown>;
    const action = body.action;

    if (action === "legacy-login") {
      const username = normalizedUsername(body.username);
      if (!username || typeof body.password !== "string" || !body.password || body.password.length > 128) {
        return json(400, { error: "Username atau password tidak valid." });
      }
      return await migrateLegacyLogin(username, body.password);
    }

    const admin = await requireAdmin(request);
    if (!admin) return json(403, { error: "Akses hanya untuk Admin yang sudah login." });

    if (action === "list-ustadz") return await listUstadz();
    const tindakan: Record<string, () => Promise<Response>> = {
      "create-ustadz": () => createUstadz(body),
      "create-santri": () => createSantri(body),
      "update-santri-contact": () => updateSantriContact(body),
      "reset-account": () => resetAccount(body),
      "disable-ustadz": () => disableUstadz(body, admin.profile.ustadz_id),
      "enable-ustadz": () => enableUstadz(body),
    };
    if (typeof action === "string" && tindakan[action]) {
      const hasil = await tindakan[action]();
      if (hasil.status === 200) await catatAudit(admin, action, body);
      return hasil;
    }
    return json(400, { error: "Action tidak dikenal." });
  } catch (error) {
    console.error("manage-accounts failed:", error);
    return json(500, { error: "Operasi akun gagal. Periksa log Edge Function." });
  }
});
