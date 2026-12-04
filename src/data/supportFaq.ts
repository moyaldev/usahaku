export type SupportFaqCategory = 'akun' | 'operasional' | 'keuangan' | 'data';

export interface SupportFaqItem {
  id: string;
  category: SupportFaqCategory;
  categoryLabelId: string;
  categoryLabelEn: string;
  showOnLogin: boolean;
  questionId: string;
  questionEn: string;
  answerId: string;
  answerEn: string;
}

export interface SupportServiceItem {
  id: string;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  whatsappTextId: string;
  whatsappTextEn: string;
}

export const SUPPORT_PHONE_DISPLAY = '081997525144';
export const SUPPORT_TEL_URL = 'tel:+6281997525144';

export function buildSupportWhatsAppUrl(message: string): string {
  return `https://wa.me/6281997525144?text=${encodeURIComponent(message)}`;
}

export const SUPPORT_SERVICES: SupportServiceItem[] = [
  {
    id: 'new_reg',
    titleId: 'Permintaan ID Registrasi Baru',
    titleEn: 'Request New Registration ID',
    descId: 'Dapatkan ID Registrasi resmi (Personal atau Pro) untuk mulai memakai UsahaKu.',
    descEn: 'Get an official Registration ID (Personal or Pro) to start using UsahaKu.',
    whatsappTextId: 'Halo Admin UsahaKu, saya ingin mendaftar dan meminta ID Registrasi baru.',
    whatsappTextEn: 'Hello UsahaKu Admin, I would like to request a new Registration ID.',
  },
  {
    id: 'reset_pw',
    titleId: 'Reset Password Akun',
    titleEn: 'Account Password Reset',
    descId: 'Lupa password login? Admin dapat mereset password tanpa menghapus data usaha Anda.',
    descEn: 'Forgot your password? Admin can reset it without deleting any business data.',
    whatsappTextId:
      'Halo Admin UsahaKu, saya lupa password dan ingin meminta Reset Password untuk ID Registrasi saya: ',
    whatsappTextEn:
      'Hello UsahaKu Admin, I forgot my password and need a password reset for my Registration ID: ',
  },
  {
    id: 'reactivate',
    titleId: 'Pemulihan / Aktivasi Ulang ID',
    titleEn: 'Account Recovery / Reactivation',
    descId: 'Mengalami kendala ID tidak ditemukan, dinonaktifkan, atau gagal masuk di perangkat baru.',
    descEn: 'Facing ID not found, deactivated status, or sign-in issues on a new device.',
    whatsappTextId:
      'Halo Admin UsahaKu, saya butuh bantuan pemulihan akses untuk ID Registrasi saya: ',
    whatsappTextEn:
      'Hello UsahaKu Admin, I need help recovering access for my Registration ID: ',
  },
  {
    id: 'tech_consult',
    titleId: 'Panduan Fitur & Migrasi Data',
    titleEn: 'Feature Guidance & Data Migration',
    descId: 'Bantuan impor/ekspor JSON, laporan keuangan, atau konsultasi pemakaian harian.',
    descEn: 'Help with JSON backup import/export, financial reports, or daily workflow.',
    whatsappTextId:
      'Halo Admin UsahaKu, saya ingin bertanya mengenai penggunaan aplikasi / pemindahan data.',
    whatsappTextEn:
      'Hello UsahaKu Admin, I have a question regarding app features or data migration.',
  },
];

export const SUPPORT_FAQS: SupportFaqItem[] = [
  {
    id: 'faq-get-id',
    category: 'akun',
    categoryLabelId: 'Akun & Login',
    categoryLabelEn: 'Account & Login',
    showOnLogin: true,
    questionId: 'Bagaimana cara mendapatkan ID Registrasi untuk masuk?',
    questionEn: 'How do I get a Registration ID to sign in?',
    answerId:
      'Hubungi nomor layanan resmi 081997525144 melalui WhatsApp untuk mendapatkan ID Registrasi (format REG-XXXX-XXXX-XXXX). Setelah menerima ID, buka tab "Buat Password" pada halaman login untuk membuat password pribadi Anda.',
    answerEn:
      'Contact our official support number 081997525144 via WhatsApp to receive a Registration ID (REG-XXXX-XXXX-XXXX). Once received, switch to the "New Password" tab on the login page to set your personal password.',
  },
  {
    id: 'faq-first-activation',
    category: 'akun',
    categoryLabelId: 'Akun & Login',
    categoryLabelEn: 'Account & Login',
    showOnLogin: true,
    questionId: 'Sudah punya ID Registrasi, kenapa belum bisa langsung masuk di tab Masuk?',
    questionEn: 'I already have a Registration ID, why cannot I sign in directly?',
    answerId:
      'ID Registrasi baru harus diaktifkan satu kali terlebih dahulu. Pilih tab "Buat Password", masukkan ID Registrasi Anda, lalu tentukan password minimal 8 karakter. Setelah itu, login selanjutnya cukup menggunakan tab "Masuk".',
    answerEn:
      'New Registration IDs must be activated once first. Switch to the "New Password" tab, enter your Registration ID, and create a password of at least 8 characters. Future sign-ins will use the "Sign In" tab.',
  },
  {
    id: 'faq-forgot-pw',
    category: 'akun',
    categoryLabelId: 'Akun & Login',
    categoryLabelEn: 'Account & Login',
    showOnLogin: true,
    questionId: 'Saya lupa password, apakah data usaha saya akan hilang jika direset?',
    questionEn: 'I forgot my password — will my business data be lost after a reset?',
    answerId:
      'Tidak hilang. Hubungi 081997525144 dengan menyertakan ID Registrasi Anda untuk meminta Reset Password. Setelah Admin mereset, buka tab "Buat Password" dan masukkan ID yang sama untuk membuat password baru — seluruh data lama otomatis tetap terhubung.',
    answerEn:
      'No data will be lost. Contact 081997525144 with your Registration ID to request a reset. After Admin resets it, go to the "New Password" tab with the same ID to set a new password — all existing records remain intact.',
  },
  {
    id: 'faq-remember-login',
    category: 'akun',
    categoryLabelId: 'Akun & Login',
    categoryLabelEn: 'Account & Login',
    showOnLogin: true,
    questionId: 'Bagaimana agar tidak perlu mengetik ulang ID dan password setiap membuka aplikasi?',
    questionEn: 'How can I stay signed in without retyping my ID and password?',
    answerId:
      'Pastikan opsi "Ingat login di perangkat ini" tetap tercentang sebelum menekan tombol Masuk. Sesi dan riwayat login Anda akan tersimpan otomatis selama Anda tidak menekan tombol Keluar Akun.',
    answerEn:
      'Keep "Remember login on this device" checked before signing in. Your session and login history stay saved automatically unless you manually sign out.',
  },
  {
    id: 'faq-revoked-id',
    category: 'akun',
    categoryLabelId: 'Akun & Login',
    categoryLabelEn: 'Account & Login',
    showOnLogin: true,
    questionId: 'Muncul pesan ID tidak ditemukan atau akses dinonaktifkan, apa solusinya?',
    questionEn: 'What if I see "ID not found" or "Access revoked"?',
    answerId:
      'Periksa kembali huruf dan angka pada ID Registrasi Anda (termasuk tanda hubung). Jika sudah benar namun masih gagal atau berstatus nonaktif, hubungi 081997525144 agar Admin dapat memeriksa dan mengaktifkan ulang ID Anda.',
    answerEn:
      'Double-check the characters in your Registration ID. If it is correct but still blocked or deactivated, reach out to 081997525144 so the Admin can verify and reactivate your ID.',
  },
  {
    id: 'faq-stock-sale',
    category: 'operasional',
    categoryLabelId: 'Penjualan & Stok',
    categoryLabelEn: 'Sales & Stock',
    showOnLogin: false,
    questionId: 'Bagaimana jika salah input transaksi penjualan atau stok tidak sesuai?',
    questionEn: 'What if I made a mistake in a sale entry or stock count?',
    answerId:
      'Anda dapat membatalkan transaksi di menu Penjualan (stok produk akan otomatis dikembalikan dan tercatat di riwayat stok). Untuk koreksi stok fisik langsung, buka Produk & Stok lalu sesuaikan jumlah stok produk terkait.',
    answerEn:
      'You can cancel the transaction in the Sales menu (stock is automatically restored and logged). For manual inventory adjustments, open Products & Stock and update the item stock directly.',
  },
  {
    id: 'faq-customer-debt',
    category: 'operasional',
    categoryLabelId: 'Penjualan & Stok',
    categoryLabelEn: 'Sales & Stock',
    showOnLogin: false,
    questionId: 'Bagaimana cara mencatat kasbon / utang pelanggan dan pelunasannya?',
    questionEn: 'How do I record customer credit (kasbon) and repayments?',
    answerId:
      'Saat membuat transaksi Penjualan, pilih metode pembayaran "Utang / Kasbon" dan pilih nama pelanggan. Total utang akan otomatis bertambah di menu Pelanggan & Utang, dan Anda bisa mencatat cicilan atau pelunasan langsung dari profil pelanggan tersebut.',
    answerEn:
      'When creating a sale, select "Utang / Kasbon" as the payment method and choose the customer. Their balance updates automatically under Customers & Credit, where you can also log partial or full repayments.',
  },
  {
    id: 'faq-finance-modes',
    category: 'keuangan',
    categoryLabelId: 'Keuangan & Laporan',
    categoryLabelEn: 'Finance & Reports',
    showOnLogin: false,
    questionId: 'Apa perbedaan Laba Rugi Sederhana dan Laba Rugi Kompleks di menu Keuangan?',
    questionEn: 'What is the difference between Simple and Complex Profit & Loss in Finance?',
    answerId:
      'Mode Laba Rugi Sederhana menampilkan ringkasan pemasukan, modal/HPP, biaya operasional, dan laba bersih yang mudah dibaca sehari-hari. Mode Kompleks menyediakan indikator akuntansi lengkap seperti Margin Laba Kotor, ROE, ROA/ROI, Rasio Lancar, Rasio Cepat, Arus Kas, dan Solvabilitas.',
    answerEn:
      'Simple P&L highlights daily revenue, COGS, operating costs, and net profit in plain terms. Complex P&L provides full accounting indicators including Gross Margin, ROE, ROA/ROI, Current Ratio, Quick Ratio, Cash Flow, and Leverage ratios.',
  },
  {
    id: 'faq-backup-migrate',
    category: 'data',
    categoryLabelId: 'Backup & Cloud',
    categoryLabelEn: 'Backup & Cloud',
    showOnLogin: false,
    questionId: 'Bagaimana cara memindahkan data usaha ke akun baru atau menyimpan cadangan?',
    questionEn: 'How do I back up my business data or move it to another account?',
    answerId:
      'Buka menu Pengaturan, lalu gunakan fitur "Ekspor Backup JSON" untuk mengunduh seluruh produk, transaksi, pelanggan, dan catatan. File JSON tersebut dapat diimpor kembali kapan saja melalui menu Pengaturan pada perangkat atau ID Registrasi lain.',
    answerEn:
      'Open Settings and click "Export JSON Backup" to download all products, sales, customers, and notes. That JSON file can be imported anytime from Settings on another device or Registration ID.',
  },
  {
    id: 'faq-cloud-sync',
    category: 'data',
    categoryLabelId: 'Backup & Cloud',
    categoryLabelEn: 'Backup & Cloud',
    showOnLogin: false,
    questionId: 'Apakah data otomatis tersinkron jika saya membuka akun dari HP dan Laptop?',
    questionEn: 'Does my data sync automatically between phone and laptop?',
    answerId:
      'Ya. Setiap perubahan disimpan ke Cloud selama koneksi internet aktif. Pastikan Anda masuk dengan ID Registrasi yang sama di kedua perangkat, lalu tunggu indikator status cloud menunjukkan "Tersinkronisasi ke Cloud".',
    answerEn:
      'Yes. Changes sync to the cloud whenever you are online. Simply sign in with the same Registration ID on both devices and ensure the header status shows "Synced to Cloud".',
  },
];
