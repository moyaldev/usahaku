import * as XLSX from 'xlsx';
import { RegistrationRecord, UsahaKuData } from '../types/business';
import { sanitizeSpreadsheetCell } from './security';

export type SpreadsheetCell = string | number | boolean | null | undefined;

export interface SpreadsheetSheet {
  name: string;
  headers: string[];
  rows: SpreadsheetCell[][];
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
}

function computeColWidths(
  headers: string[],
  rows: SpreadsheetCell[][]
): XLSX.ColInfo[] {
  return headers.map((header, colIdx) => {
    let maxLen = String(header ?? '').length;
    for (const row of rows) {
      const val = row[colIdx];
      const len = String(val ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });
}

function downloadWorkbook(wb: XLSX.WorkBook, filename: string): void {
  const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbOut], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.toLowerCase().endsWith('.xlsx')
    ? filename
    : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToSpreadsheet(
  filename: string,
  sheets: SpreadsheetSheet[]
): void {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    let base = sanitizeSheetName(sheet.name);
    let candidate = base;
    let counter = 2;
    while (usedNames.has(candidate)) {
      const suffix = ` (${counter++})`;
      candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    }
    usedNames.add(candidate);

    const safeHeaders = sheet.headers.map((h) => sanitizeSpreadsheetCell(h));
    const safeRows = sheet.rows.map((row) => row.map((cell) => sanitizeSpreadsheetCell(cell)));
    const aoa: SpreadsheetCell[][] = [safeHeaders, ...safeRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = computeColWidths(sheet.headers, safeRows);
    XLSX.utils.book_append_sheet(wb, ws, candidate);
  }

  downloadWorkbook(wb, filename);
}

export function exportToJson(filename: string, payload: unknown): void {
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.toLowerCase().endsWith('.json')
    ? filename
    : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupSpreadsheet(filename: string, data: UsahaKuData): void {
  const safeAvatarCell =
    data.profile.avatarUrl && data.profile.avatarUrl.length > 30_000
      ? '[Foto Unggahan Tersimpan di Backup JSON]'
      : data.profile.avatarUrl;

  const profileRows: SpreadsheetCell[][] = [
    ['namaUsaha', data.profile.namaUsaha],
    ['taglineUsaha', data.profile.taglineUsaha],
    ['kategoriUsaha', data.profile.kategoriUsaha],
    ['alamat', data.profile.alamat],
    ['telepon', data.profile.telepon],
    ['namaPemilik', data.profile.namaPemilik],
    ['emailPemilik', data.profile.emailPemilik],
    ['avatarUrl', safeAvatarCell],
    ['mataUang', data.profile.mataUang],
    ['batasStokMenipisDefault', data.profile.batasStokMenipisDefault],
    ['version', data.version],
    ['lastUpdated', data.lastUpdated],
  ];

  exportToSpreadsheet(filename, [
    {
      name: 'Profil Usaha',
      headers: ['Field', 'Nilai'],
      rows: profileRows,
    },
    {
      name: 'Produk',
      headers: [
        'ID',
        'Nama Produk',
        'SKU',
        'Kategori',
        'Harga Modal',
        'Harga Jual',
        'Stok',
        'Stok Minimum',
        'Satuan',
        'Dibuat',
        'Diperbarui',
      ],
      rows: data.products.map((p) => [
        p.id,
        p.nama,
        p.sku,
        p.kategori,
        p.hargaModal,
        p.hargaJual,
        p.stok,
        p.stokMinimum,
        p.satuan,
        p.createdAt,
        p.updatedAt,
      ]),
    },
    {
      name: 'Riwayat Stok',
      headers: [
        'ID',
        'ID Produk',
        'Nama Produk',
        'Tipe',
        'Jumlah',
        'Stok Sebelum',
        'Stok Sesudah',
        'Referensi',
        'Catatan',
        'Tanggal',
      ],
      rows: data.stockHistory.map((h) => [
        h.id,
        h.productId,
        h.productName,
        h.tipe,
        h.jumlah,
        h.stokSebelum,
        h.stokSesudah,
        h.referensi,
        h.catatan,
        h.tanggal,
      ]),
    },
    {
      name: 'Penjualan',
      headers: [
        'ID',
        'No Invoice',
        'Tanggal',
        'ID Pelanggan',
        'Pelanggan',
        'Metode Pembayaran',
        'Total Harga',
        'Total Modal',
        'Keuntungan',
        'Status',
        'Catatan',
        'Detail Item',
        'Items JSON',
      ],
      rows: data.sales.map((s) => [
        s.id,
        s.nomorInvoice,
        s.tanggal,
        s.customerId || '',
        s.customerName,
        s.metodePembayaran,
        s.totalHarga,
        s.totalModal,
        s.totalKeuntungan,
        s.status,
        s.catatan,
        s.items.map((i) => `${i.qty}x ${i.productName}`).join('; '),
        JSON.stringify(s.items),
      ]),
    },
    {
      name: 'Pelanggan',
      headers: [
        'ID',
        'Nama',
        'Kontak',
        'Alamat',
        'Catatan',
        'Total Utang',
        'Total Pembelian',
        'Jumlah Transaksi',
        'Dibuat',
      ],
      rows: data.customers.map((c) => [
        c.id,
        c.nama,
        c.kontak,
        c.alamat,
        c.catatan,
        c.totalUtang,
        c.totalPembelian,
        c.jumlahTransaksi,
        c.createdAt,
      ]),
    },
    {
      name: 'Catatan Utang',
      headers: [
        'ID',
        'ID Pelanggan',
        'Nama Pelanggan',
        'Tipe',
        'Jumlah',
        'Metode',
        'Catatan',
        'Tanggal',
        'ID Penjualan',
      ],
      rows: data.debtRecords.map((d) => [
        d.id,
        d.customerId,
        d.customerName,
        d.tipe,
        d.jumlah,
        d.metode,
        d.catatan,
        d.tanggal,
        d.saleId || '',
      ]),
    },
    {
      name: 'Pemasok',
      headers: [
        'ID',
        'Nama',
        'Kontak',
        'Alamat',
        'Produk Disediakan',
        'Catatan',
        'Dibuat',
      ],
      rows: data.suppliers.map((sup) => [
        sup.id,
        sup.nama,
        sup.kontak,
        sup.alamat,
        sup.produkDisediakan.join(', '),
        sup.catatan,
        sup.createdAt,
      ]),
    },
    {
      name: 'Pembelian',
      headers: [
        'ID',
        'No PO',
        'Tanggal',
        'ID Pemasok',
        'Pemasok',
        'Metode Pembayaran',
        'Total Biaya',
        'Catatan',
        'Detail Item',
        'Items JSON',
      ],
      rows: data.purchases.map((po) => [
        po.id,
        po.nomorPO,
        po.tanggal,
        po.supplierId,
        po.supplierName,
        po.metodePembayaran,
        po.totalBiaya,
        po.catatan,
        po.items.map((i) => `${i.qty}x ${i.productName}`).join('; '),
        JSON.stringify(po.items),
      ]),
    },
    {
      name: 'Keuangan',
      headers: [
        'ID',
        'Tanggal',
        'Tipe',
        'Kategori',
        'Deskripsi',
        'Jumlah',
        'Metode',
        'Referensi ID',
      ],
      rows: data.finance.map((f) => [
        f.id,
        f.tanggal,
        f.tipe,
        f.kategori,
        f.deskripsi,
        f.jumlah,
        f.metode,
        f.referensiId || '',
      ]),
    },
    {
      name: 'Pesanan & Agenda',
      headers: [
        'ID',
        'Judul',
        'Tipe',
        'ID Pelanggan',
        'Pelanggan',
        'Kontak',
        'Ringkasan Produk',
        'Estimasi Nilai',
        'Status',
        'Tanggal Pesan',
        'Tenggat Waktu',
        'Catatan',
      ],
      rows: data.orders.map((o) => [
        o.id,
        o.judul,
        o.tipe,
        o.customerId || '',
        o.customerName,
        o.kontak,
        o.produkRingkasan,
        o.estimasiNilai,
        o.status,
        o.tanggalPesan,
        o.tenggatWaktu,
        o.catatan,
      ]),
    },
    {
      name: 'Catatan',
      headers: [
        'ID',
        'Judul',
        'Isi Catatan',
        'Kategori',
        'Warna Label',
        'Disematkan',
        'Tanggal',
        'Dibuat',
        'Diperbarui',
      ],
      rows: (data.notes || []).map((n) => [
        n.id,
        n.judul,
        n.isi,
        n.kategori,
        n.warna,
        n.disematkan ? 'Ya' : 'Tidak',
        n.tanggal,
        n.createdAt,
        n.updatedAt,
      ]),
    },
  ]);
}

export function exportRegistrationsSpreadsheet(
  filename: string,
  registrations: RegistrationRecord[]
): void {
  exportToSpreadsheet(filename, [
    {
      name: 'Daftar Nomor Registrasi',
      headers: [
        'ID Registrasi',
        'Paket',
        'Status',
        'Password Dibuat',
        'Nama Pengguna / Label',
        'UID Akun',
        'Tanggal Dibuat',
        'Tanggal Diaktifkan',
      ],
      rows: registrations.map((r) => [
        r.registrationId,
        r.plan === 'pro' ? 'Pro' : 'Personal',
        r.status === 'pending'
          ? 'Menunggu Aktivasi'
          : r.status === 'active'
          ? 'Aktif'
          : 'Dinonaktifkan',
        r.passwordSet ? 'Sudah' : 'Belum',
        r.buyerLabel || '-',
        r.claimedByUid || '-',
        r.createdAt,
        r.status === 'pending' ? '-' : r.claimedAt,
      ]),
    },
  ]);
}
