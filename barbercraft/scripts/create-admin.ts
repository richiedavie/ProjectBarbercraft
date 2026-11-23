/**
 * scripts/create-admin.ts
 *
 * Skrip CLI untuk membuat akun Admin awal atau mempromosikan user ke ADMIN.
 * Menolak berjalan jika tidak ada argumen email atau password kosong.
 * Password tidak dicetak ke layar/konsol.
 *
 * Pemakaian:
 * npx tsx scripts/create-admin.ts <email> [nama]
 * Password dibaca dari env ADMIN_PASSWORD atau interaktif dari stdin terminal.
 */

import { prisma } from "../src/lib/prisma";
import { auth } from "../src/lib/auth/better-auth";
import readline from "readline";

async function promptPassword(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Sembunyikan output ketikan jika tty
    const stdin = process.stdin;
    if (stdin.isTTY) {
      stdin.on("data", (char) => {
        const charStr = char.toString("utf-8");
        switch (charStr) {
          case "\n":
          case "\r":
          case "\u0004":
            break;
          default:
            process.stdout.write("\x1B[2K\x1B[200D" + prompt + "*".repeat(0));
            break;
        }
      });
    }

    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const email = args[0]?.trim().toLowerCase();
  const name = args[1]?.trim() || "Administrator";

  if (!email || !email.includes("@")) {
    console.error("Error: Masukkan alamat email yang valid sebagai argumen pertama.");
    console.error("Contoh: npx tsx scripts/create-admin.ts admin@barbercraft.id [Nama]");
    process.exit(1);
  }

  let password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) {
    password = await promptPassword("Masukkan kata sandi admin (minimal 8 karakter): ");
  }

  if (!password || password.length < 8) {
    console.error("Error: Kata sandi admin minimal 8 karakter.");
    process.exit(1);
  }

  console.log(`\nMemproses pembuatan/pembaruan admin untuk: ${email}`);

  // Cek apakah user sudah ada
  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    // Update role ke ADMIN
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: "ADMIN",
        suspendedAt: null,
        suspendedReason: null,
      },
    });
    console.log(`Berhasil memperbarui peran pengguna ${email} menjadi ADMIN.`);
  } else {
    // Daftarkan via Better Auth API agar password di-hash secara identik
    const userRes = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name,
      },
    });

    if (!userRes || !userRes.user) {
      console.error("Gagal mendaftarkan akun admin via Better Auth.");
      process.exit(1);
    }

    // Ubah role menjadi ADMIN di database
    await prisma.user.update({
      where: { id: userRes.user.id },
      data: {
        role: "ADMIN",
      },
    });

    console.log(`Akun Admin ${email} berhasil dibuat.`);
  }

  await prisma.$disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("Terjadi kesalahan:", err.message || err);
  process.exit(1);
});

