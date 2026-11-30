import * as XLSX from 'xlsx';
import {
  BusinessProfile,
  Customer,
  DebtRecord,
  FinanceEntry,
  LicenseCodeRecord,
  OrderAgenda,
  Product,
  Purchase,
  Sale,
  StockHistory,
  Supplier,
  UsahaKuData,
} from '../types/business';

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

    const aoa: SpreadsheetCell[][] = [sheet.headers, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = computeColWidths(sheet.headers, sheet.rows);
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
  const profileRows: SpreadsheetCell[][] = [
    ['namaUsaha', data.profile.namaUsaha],
    ['taglineUsaha', data.profile.taglineUsaha],
    ['kategoriUsaha', data.profile.kategoriUsaha],
    ['alamat', data.profile.alamat],
    ['telepon', data.profile.telepon],
    ['namaPemilik', data.profile.namaPemilik],
    ['emailPemilik', data.profile.emailPemilik],
    ['avatarUrl', data.profile.avatarUrl],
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
  ]);
}

function readSheetRows(wb: XLSX.WorkBook, sheetName: string): Record<string, unknown>[] {
  const ws = wb.Sheets[sheetName];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
}

export function parseBackupSpreadsheet(buffer: ArrayBuffer): UsahaKuData {
  const wb = XLSX.read(buffer, { type: 'array' });

  const hasCoreSheets =
    Boolean(wb.Sheets['Profil Usaha']) &&
    Boolean(wb.Sheets['Produk']) &&
    Boolean(wb.Sheets['Penjualan']) &&
    Boolean(wb.Sheets['Keuangan']);

  if (!hasCoreSheets) {
    throw new Error('Sheet backup UsahaKu tidak lengkap.');
  }

  const profileRows = readSheetRows(wb, 'Profil Usaha');
  const profileMap = new Map<string, unknown>();
  for (const r of profileRows) {
    const key = String(r['Field'] ?? '').trim();
    if (key) profileMap.set(key, r['Nilai']);
  }

  const profile: BusinessProfile = {
    namaUsaha: String(profileMap.get('namaUsaha') || 'UsahaKu'),
    taglineUsaha: String(profileMap.get('taglineUsaha') || ''),
    kategoriUsaha: String(profileMap.get('kategoriUsaha') || 'UMKM'),
    alamat: String(profileMap.get('alamat') || ''),
    telepon: String(profileMap.get('telepon') || ''),
    namaPemilik: String(profileMap.get('namaPemilik') || 'Pemilik Usaha'),
    emailPemilik: String(profileMap.get('emailPemilik') || ''),
    avatarUrl: String(profileMap.get('avatarUrl') || ''),
    mataUang: 'IDR',
    batasStokMenipisDefault: Number(profileMap.get('batasStokMenipisDefault') || 5) || 5,
  };

  const products: Product[] = readSheetRows(wb, 'Produk').map((r) => ({
    id: String(r['ID'] || ''),
    nama: String(r['Nama Produk'] || ''),
    sku: String(r['SKU'] || ''),
    kategori: String(r['Kategori'] || 'Umum'),
    hargaModal: Number(r['Harga Modal'] || 0),
    hargaJual: Number(r['Harga Jual'] || 0),
    stok: Number(r['Stok'] || 0),
    stokMinimum: Number(r['Stok Minimum'] || 5),
    satuan: String(r['Satuan'] || 'pcs'),
    createdAt: String(r['Dibuat'] || new Date().toISOString()),
    updatedAt: String(r['Diperbarui'] || new Date().toISOString()),
  }));

  const stockHistory: StockHistory[] = readSheetRows(wb, 'Riwayat Stok').map((r) => ({
    id: String(r['ID'] || ''),
    productId: String(r['ID Produk'] || ''),
    productName: String(r['Nama Produk'] || ''),
    tipe: (String(r['Tipe'] || 'penyesuaian') as StockHistory['tipe']),
    jumlah: Number(r['Jumlah'] ?? r['Perubahan'] ?? 0),
    stokSebelum: Number(r['Stok Sebelum'] || 0),
    stokSesudah: Number(r['Stok Sesudah'] || 0),
    referensi: String(r['Referensi'] || ''),
    catatan: String(r['Catatan'] || ''),
    tanggal: String(r['Tanggal'] || new Date().toISOString()),
  }));

  const sales: Sale[] = readSheetRows(wb, 'Penjualan').map((r) => {
    let items: Sale['items'] = [];
    try {
      const parsed = JSON.parse(String(r['Items JSON'] || '[]'));
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
    const custId = String(r['ID Pelanggan'] || '').trim();
    return {
      id: String(r['ID'] || ''),
      nomorInvoice: String(r['No Invoice'] || ''),
      tanggal: String(r['Tanggal'] || new Date().toISOString()),
      ...(custId ? { customerId: custId } : {}),
      customerName: String(r['Pelanggan'] || 'Pelanggan Umum'),
      metodePembayaran: (String(r['Metode Pembayaran'] || 'Tunai') as Sale['metodePembayaran']),
      items,
      totalHarga: Number(r['Total Harga'] || 0),
      totalModal: Number(r['Total Modal'] || 0),
      totalKeuntungan: Number(r['Keuntungan'] || 0),
      status: (String(r['Status'] || 'selesai') as Sale['status']),
      catatan: String(r['Catatan'] || ''),
    };
  });

  const customers: Customer[] = readSheetRows(wb, 'Pelanggan').map((r) => ({
    id: String(r['ID'] || ''),
    nama: String(r['Nama'] || ''),
    kontak: String(r['Kontak'] || ''),
    alamat: String(r['Alamat'] || ''),
    catatan: String(r['Catatan'] || ''),
    totalUtang: Number(r['Total Utang'] || 0),
    totalPembelian: Number(r['Total Pembelian'] || 0),
    jumlahTransaksi: Number(r['Jumlah Transaksi'] || 0),
    createdAt: String(r['Dibuat'] || new Date().toISOString()),
  }));

  const debtRecords: DebtRecord[] = readSheetRows(wb, 'Catatan Utang').map((r) => {
    const saleId = String(r['ID Penjualan'] || '').trim();
    return {
      id: String(r['ID'] || ''),
      customerId: String(r['ID Pelanggan'] || ''),
      customerName: String(r['Nama Pelanggan'] || ''),
      tipe: (String(r['Tipe'] || 'tambah_utang') as DebtRecord['tipe']),
      jumlah: Number(r['Jumlah'] || 0),
      metode: String(r['Metode'] || 'Tunai'),
      catatan: String(r['Catatan'] || ''),
      tanggal: String(r['Tanggal'] || new Date().toISOString()),
      ...(saleId ? { saleId } : {}),
    };
  });

  const suppliers: Supplier[] = readSheetRows(wb, 'Pemasok').map((r) => ({
    id: String(r['ID'] || ''),
    nama: String(r['Nama'] || ''),
    kontak: String(r['Kontak'] || ''),
    alamat: String(r['Alamat'] || ''),
    produkDisediakan: String(r['Produk Disediakan'] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    catatan: String(r['Catatan'] || ''),
    createdAt: String(r['Dibuat'] || new Date().toISOString()),
  }));

  const purchases: Purchase[] = readSheetRows(wb, 'Pembelian').map((r) => {
    let items: Purchase['items'] = [];
    try {
      const parsed = JSON.parse(String(r['Items JSON'] || '[]'));
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
    return {
      id: String(r['ID'] || ''),
      nomorPO: String(r['No PO'] || ''),
      tanggal: String(r['Tanggal'] || new Date().toISOString()),
      supplierId: String(r['ID Pemasok'] || ''),
      supplierName: String(r['Pemasok'] || ''),
      items,
      totalBiaya: Number(r['Total Biaya'] || 0),
      metodePembayaran: String(r['Metode Pembayaran'] || 'Transfer Bank'),
      catatan: String(r['Catatan'] || ''),
    };
  });

  const finance: FinanceEntry[] = readSheetRows(wb, 'Keuangan').map((r) => {
    const refId = String(r['Referensi ID'] || '').trim();
    return {
      id: String(r['ID'] || ''),
      tanggal: String(r['Tanggal'] || ''),
      tipe: (String(r['Tipe'] || 'pemasukan') as FinanceEntry['tipe']),
      kategori: String(r['Kategori'] || 'Lainnya'),
      deskripsi: String(r['Deskripsi'] || ''),
      jumlah: Number(r['Jumlah'] || 0),
      metode: String(r['Metode'] || 'Tunai'),
      ...(refId ? { referensiId: refId } : {}),
    };
  });

  const orders: OrderAgenda[] = readSheetRows(wb, 'Pesanan & Agenda').map((r) => {
    const custId = String(r['ID Pelanggan'] || '').trim();
    return {
      id: String(r['ID'] || ''),
      judul: String(r['Judul'] || ''),
      tipe: (String(r['Tipe'] || 'pesanan') as OrderAgenda['tipe']),
      ...(custId ? { customerId: custId } : {}),
      customerName: String(r['Pelanggan'] || 'Internal / Umum'),
      kontak: String(r['Kontak'] || ''),
      produkRingkasan: String(r['Ringkasan Produk'] || ''),
      estimasiNilai: Number(r['Estimasi Nilai'] || 0),
      status: (String(r['Status'] || 'menunggu') as OrderAgenda['status']),
      tanggalPesan: String(r['Tanggal Pesan'] || ''),
      tenggatWaktu: String(r['Tenggat Waktu'] || ''),
      catatan: String(r['Catatan'] || ''),
    };
  });

  return {
    version: String(profileMap.get('version') || '2.0'),
    profile,
    products,
    stockHistory,
    sales,
    customers,
    debtRecords,
    suppliers,
    purchases,
    finance,
    orders,
    lastUpdated: String(profileMap.get('lastUpdated') || new Date().toISOString()),
  };
}

export function exportLicensesSpreadsheet(
  filename: string,
  licenses: LicenseCodeRecord[]
): void {
  exportToSpreadsheet(filename, [
    {
      name: 'Daftar Lisensi Lynk.id',
      headers: [
        'Kode Lisensi',
        'Paket',
        'Status',
        'Catatan / Batch Pembeli',
        'UID Akun Pengklaim',
        'Tanggal Dibuat',
        'Tanggal Diklaim',
      ],
      rows: licenses.map((l) => [
        l.code,
        l.plan === 'pro' ? 'Pro' : 'Personal',
        l.status === 'available' ? 'Tersedia' : l.status === 'active' ? 'Aktif' : 'Dicabut',
        l.buyerLabel || '-',
        l.claimedByUid || '-',
        l.createdAt,
        l.status === 'available' ? '-' : l.claimedAt,
      ]),
    },
  ]);
}
