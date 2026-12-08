import React, { useState, useEffect } from 'react';
import { Plus, Search, FileText, CheckCircle, Clock, Edit3 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

// Helper: format angka ke format desimal Indonesia (1500000 → 1.500.000)
const formatRupiah = (value: number): string => {
  return value.toLocaleString('id-ID');
};

// Helper: parse string format desimal kembali ke number (1.500.000 → 1500000)
const parseRupiah = (value: string): number => {
  return Number(value.replace(/\./g, '').replace(/[^0-9]/g, '')) || 0;
};

// Helper: hitung otomatis tanggal & jam selesai sewa berdasarkan jenis & lama durasi
const computeEstimatedEnd = (
  startDate: string,
  startTime: string,
  durationType: string,
  durationValue: number | ''
): { endDate: string; endTime: string } | null => {
  if (!startDate || !durationType || !durationValue || Number(durationValue) <= 0) return null;
  const cleanTime = startTime && startTime.includes(':') ? startTime : '08:00';
  const [y, m, d] = startDate.split('-').map(Number);
  const [hh, mm] = cleanTime.split(':').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d, hh || 0, mm || 0, 0);
  const dur = Number(durationValue);
  if (durationType === 'JAM') {
    dt.setHours(dt.getHours() + dur);
  } else if (durationType === 'BULAN') {
    dt.setMonth(dt.getMonth() + dur);
  } else {
    dt.setDate(dt.getDate() + dur);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    endDate: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`,
    endTime: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
  };
};

interface CustomerOption {
  id: number;
  name: string;
}

interface UnitOption {
  id: number;
  unit_code: string;
  brand: string;
  capacity_ton: number;
  status: string;
}

export const Orders: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([
    {
      id: 1,
      order_number: 'ORD-202609-0001',
      customer_name: 'PT. Pelabuhan Samudera Raya',
      order_date: '2026-09-24',
      start_date: '2026-09-24',
      end_date: '2026-09-26',
      rental_duration_type: 'HARI',
      duration_value: 3,
      project_location: 'Kawasan Industri Cilegon Kav 12, Area Dermaga 3',
      required_capacity_ton: 5.0,
      unit_code: 'FL-02 (5.0 Ton)',
      agreed_price: 5400000,
      status: 'ACTIVE',
      po_reference: 'PO-PSR/IX/2026/88'
    },
    {
      id: 2,
      order_number: 'ORD-202609-0002',
      customer_name: 'PT. Mega Baja Mandiri',
      order_date: '2026-09-24',
      start_date: '2026-09-25',
      end_date: '2026-09-25',
      rental_duration_type: 'HARI',
      duration_value: 1,
      project_location: 'Jl. Raya Narogong Km 14, Bekasi',
      required_capacity_ton: 7.0,
      unit_code: 'FL-03 (7.0 Ton)',
      agreed_price: 2500000,
      status: 'ACTIVE',
      po_reference: 'PO-MBM-2026-44'
    },
    {
      id: 3,
      order_number: 'ORD-202609-0003',
      customer_name: 'CV. Makmur Jaya Abadi',
      order_date: '2026-09-24',
      start_date: '2026-09-27',
      end_date: '2026-09-28',
      rental_duration_type: 'HARI',
      duration_value: 2,
      project_location: 'Jl. Industri Pergudangan No. 45, Tangerang',
      required_capacity_ton: 3.0,
      unit_code: 'FL-01 (3.0 Ton)',
      agreed_price: 2400000,
      status: 'PENDING',
      po_reference: 'Via Telepon (Pak Joko)'
    }
  ]);

  const [showModal, setShowModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [originalUnitId, setOriginalUnitId] = useState<number>(0);
  const [filterYear, setFilterYear] = useState<string>(String(new Date().getFullYear()));
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    type: 'PT',
    phone: '',
  });
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [priceDisplay, setPriceDisplay] = useState('1.500.000');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getDefaultFormData = () => {
    const now = new Date();
    const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const defaultUnit = units.find(u => u.status === 'AVAILABLE');
    return {
      customer_id: customers[0]?.id || 0,
      po_reference: '',
      rental_duration_type: '',
      duration_value: '' as number | '',
      start_date: now.toISOString().split('T')[0],
      start_time: curTime,
      required_capacity_ton: defaultUnit?.capacity_ton || 3.0,
      unit_id: defaultUnit?.id || 0,
      project_location: '',
      location_pic_name: '',
      location_pic_phone: '',
      agreed_price: 1500000,
    };
  };

  const [formData, setFormData] = useState(getDefaultFormData());

  // Ambil data customers dari backend
  useEffect(() => {
    api.get('/customers')
      .then((res) => {
        if (res.data.success && res.data.data) {
          const mapped = res.data.data.map((c: any) => ({ id: c.id, name: c.name }));
          setCustomers(mapped);
          if (mapped.length > 0) {
            setFormData(prev => ({ ...prev, customer_id: mapped[0].id }));
          }
        }
      })
      .catch(() => {});
  }, []);

  // Ambil data units dari backend
  useEffect(() => {
    api.get('/units')
      .then((res) => {
        if (res.data.success && res.data.data) {
          const mapped = res.data.data.map((u: any) => ({
            id: u.id,
            unit_code: u.unit_code,
            brand: u.brand,
            capacity_ton: u.capacity_ton,
            status: u.status,
          }));
          setUnits(mapped);
          const available = mapped.filter((u: UnitOption) => u.status === 'AVAILABLE');
          if (available.length > 0) {
            setFormData(prev => ({ ...prev, unit_id: available[0].id, required_capacity_ton: available[0].capacity_ton }));
          }
        }
      })
      .catch(() => {});
  }, []);

  const mapOrderFromAPI = (item: any) => ({
    id: item.id,
    order_number: item.order_number,
    customer_id: item.customer_id,
    customer_name: item.customer ? item.customer.name : 'Customer',
    order_date: item.order_date,
    start_date: item.start_date,
    start_time: item.start_time || '08:00',
    end_date: item.end_date || item.start_date,
    end_time: item.end_time || item.start_time || '08:00',
    rental_duration_type: item.rental_duration_type,
    duration_value: item.duration_value,
    project_location: item.project_location,
    location_pic_name: item.location_pic_name || '',
    location_pic_phone: item.location_pic_phone || '',
    required_capacity_ton: item.required_capacity_ton,
    unit_id: item.unit_id || 0,
    unit_code: item.unit ? `${item.unit.unit_code} (${item.unit.capacity_ton}T)` : 'FL-01',
    agreed_price: item.agreed_price,
    status: item.status,
    po_reference: item.po_reference || '-',
    created_by: item.created_by,
  });

  useEffect(() => {
    // Ambil data order langsung dari backend Golang
    api.get('/orders')
      .then((res) => {
        if (res.data.success && res.data.data && res.data.data.length > 0) {
          setOrders(res.data.data.map(mapOrderFromAPI));
        }
      })
      .catch((err) => {
        console.log('Backend sync offline fallback:', err);
      });
  }, []);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setIsSubmitting(true);

    try {
      let targetCustomerId = Number(formData.customer_id);
      let targetCustomerName = customers.find(c => c.id === targetCustomerId)?.name || 'Customer';

      // Jika input customer baru secara manual, simpan ke Master Pelanggan dulu
      if (isNewCustomer) {
        if (!newCustomer.name.trim()) {
          setSubmitError('Nama Customer / Perusahaan baru wajib diisi.');
          setIsSubmitting(false);
          return;
        }
        const custCode = `CUST-${Date.now().toString().slice(-5)}`;
        const custRes = await api.post('/customers', {
          customer_code: custCode,
          name: newCustomer.name.trim(),
          type: newCustomer.type,
          pic_name: formData.location_pic_name || newCustomer.name.trim(),
          phone: newCustomer.phone || formData.location_pic_phone || '-',
          email: '',
          address: formData.project_location || 'Alamat Proyek',
        });

        if (custRes.data?.success && custRes.data?.data) {
          const createdCust = custRes.data.data;
          targetCustomerId = createdCust.id;
          targetCustomerName = createdCust.name;
          setCustomers((prev) => [...prev, { id: createdCust.id, name: createdCust.name }]);
        } else {
          throw new Error('Gagal menyimpan data customer baru.');
        }
      }

      const selectedUnit = units.find(u => u.id === formData.unit_id);
      const isKeepingSameUnit = editingOrderId !== null && formData.unit_id === originalUnitId;
      if (!selectedUnit || (!isKeepingSameUnit && selectedUnit.status !== 'AVAILABLE')) {
        setSubmitError('Pilih unit forklift yang berstatus READY terlebih dahulu.');
        setIsSubmitting(false);
        return;
      }

      const payload = {
        customer_id: targetCustomerId,
        order_date: new Date().toISOString().split('T')[0],
        start_date: formData.start_date,
        start_time: formData.start_time || '08:00',
        rental_duration_type: formData.rental_duration_type,
        duration_value: Number(formData.duration_value),
        project_location: formData.project_location || 'Area Proyek Klien',
        location_pic_name: formData.location_pic_name,
        location_pic_phone: formData.location_pic_phone || newCustomer.phone,
        required_capacity_ton: Number(formData.required_capacity_ton),
        unit_id: Number(formData.unit_id),
        agreed_price: Number(formData.agreed_price),
        po_reference: formData.po_reference || 'Pesanan Telepon/Online',
      };

      if (editingOrderId !== null) {
        const res = await api.put(`/orders/${editingOrderId}`, payload);
        if (res.data?.success && res.data?.data) {
          const updatedMapped = mapOrderFromAPI(res.data.data);
          setOrders((prev) => prev.map((o) => (o.id === editingOrderId ? updatedMapped : o)));
          setShowModal(false);
          setEditingOrderId(null);
          setOriginalUnitId(0);
          setFormData(getDefaultFormData());
          setIsNewCustomer(false);
          setCustomerSearch('');
          setNewCustomer({ name: '', type: 'PT', phone: '' });
          setPriceDisplay('1.500.000');
        }
      } else {
        const res = await api.post('/orders', payload);
        if (res.data.success) {
          const item = res.data.data;
          const est = computeEstimatedEnd(
            item.start_date,
            item.start_time || formData.start_time,
            item.rental_duration_type,
            item.duration_value
          );
          const newOrder = {
            ...mapOrderFromAPI(item),
            customer_name: targetCustomerName,
            unit_code: selectedUnit ? `${selectedUnit.unit_code} (${selectedUnit.capacity_ton} Ton)` : 'FL-01',
            end_date: item.end_date || est?.endDate || item.start_date,
            end_time: item.end_time || est?.endTime || formData.start_time,
          };
          setOrders([newOrder, ...orders]);
          setShowModal(false);
          setFormData(getDefaultFormData());
          setIsNewCustomer(false);
          setCustomerSearch('');
          setNewCustomer({ name: '', type: 'PT', phone: '' });
          setPriceDisplay('1.500.000');
        }
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Gagal menyimpan pesanan. Periksa koneksi ke server.';
      setSubmitError(msg);
      console.error('Error creating order:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler perubahan input harga dengan format desimal otomatis
  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\./g, '').replace(/[^0-9]/g, '');
    const num = Number(raw) || 0;
    setPriceDisplay(formatRupiah(num));
    setFormData({ ...formData, agreed_price: num });
  };

  // Handler ketika modal dibuka untuk pesanan baru
  const openModal = () => {
    setSubmitError('');
    setEditingOrderId(null);
    setOriginalUnitId(0);
    setIsNewCustomer(false);
    setCustomerSearch('');
    const def = getDefaultFormData();
    setFormData(def);
    setPriceDisplay(formatRupiah(def.agreed_price));
    setShowModal(true);
  };

  // Handler ketika modal dibuka untuk edit pesanan yang sudah ada
  const openEditModal = (order: any) => {
    setSubmitError('');
    setEditingOrderId(order.id);
    setOriginalUnitId(order.unit_id || 0);
    setIsNewCustomer(false);
    setCustomerSearch('');
    setFormData({
      customer_id: order.customer_id || customers[0]?.id || 0,
      po_reference: order.po_reference === '-' ? '' : (order.po_reference || ''),
      rental_duration_type: order.rental_duration_type || 'HARI',
      duration_value: order.duration_value || 1,
      start_date: order.start_date || new Date().toISOString().split('T')[0],
      start_time: order.start_time || '08:00',
      required_capacity_ton: order.required_capacity_ton || 3.0,
      unit_id: order.unit_id || 0,
      project_location: order.project_location || '',
      location_pic_name: order.location_pic_name || '',
      location_pic_phone: order.location_pic_phone || '',
      agreed_price: order.agreed_price || 0,
    });
    setPriceDisplay(formatRupiah(order.agreed_price || 0));
    setShowModal(true);
  };

  const availableYears = Array.from(
    new Set(
      orders
        .map((o) => (o.start_date || o.order_date || '').substring(0, 4))
        .filter((y) => y.length === 4)
    )
  ).sort((a, b) => b.localeCompare(a));

  const filteredOrders = filterYear === 'ALL'
    ? orders
    : orders.filter((o) => (o.start_date || o.order_date || '').startsWith(filterYear));

  return (
    <div className="page-body">
      <div className="content-card">
        <div className="card-header-row">
          <div>
            <h2 className="card-title">Daftar Pesanan Sewa (Rental Orders)</h2>
            <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
              Pencatatan pesanan dari customer (Telepon / Formulir PO) oleh Staff Administrasi
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              style={{
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                fontWeight: 600,
                color: '#0f172a',
                background: '#f8fafc',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">Semua Tahun ({orders.length})</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>Tahun {yr}</option>
              ))}
            </select>
            <button className="btn-primary" onClick={openModal}>
              <Plus size={18} />
              Input Pesanan Baru
            </button>
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>No. Pesanan</th>
                <th>Mulai & Selesai</th>
                <th>Customer / Referensi PO</th>
                <th>Durasi Sewa</th>
                <th>Kapasitas & Unit</th>
                <th>Lokasi Proyek</th>
                <th>Total Nilai</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const canEdit = user?.role === 'direktur' || !order.created_by || order.created_by === user?.id;
                return (
                <tr key={order.id}>
                  <td style={{ fontWeight: 700, color: '#2563eb' }}>{order.order_number}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>
                      {order.start_date} {order.start_time ? `(${order.start_time})` : ''}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      s/d {order.end_date || order.start_date} {order.end_time ? `(${order.end_time})` : ''}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{order.customer_name}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Ref: {order.po_reference}</div>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600 }}>{order.duration_value} {order.rental_duration_type}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{order.required_capacity_ton} Ton</div>
                    <div style={{ fontSize: '11px', color: '#475569' }}>{order.unit_code}</div>
                  </td>
                  <td style={{ maxWidth: '240px', fontSize: '12px' }}>
                    {order.project_location}
                  </td>
                  <td style={{ fontWeight: 700, color: '#0f172a' }}>
                    Rp {order.agreed_price.toLocaleString('id-ID')}
                  </td>
                  <td>
                    {order.status === 'ACTIVE' && (
                      <span className="badge badge-working">
                        AKTIF / BERJALAN
                      </span>
                    )}
                    {order.status === 'PENDING' && (
                      <span className="badge badge-assigned">
                        MENUNGGU SJ
                      </span>
                    )}
                    {order.status === 'COMPLETED' && (
                      <span className="badge badge-ready">
                        SELESAI
                      </span>
                    )}
                  </td>
                  <td>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditModal(order)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          color: '#1e3a8a',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                        title="Edit Pesanan Sewa"
                      >
                        <Edit3 size={13} />
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Input Pesanan (Form Input Pesanan Sesuai Diagram Alur) */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>
              {editingOrderId !== null ? 'Edit Pesanan Sewa' : 'Form Input Pesanan Sewa Baru'}
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>
              {editingOrderId !== null
                ? 'Perbarui data pesanan sewa yang telah diinputkan'
                : 'Input data pesanan yang diterima dari customer via telepon atau dokumen PO'}
            </p>

            {submitError && (
              <div style={{
                background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b',
                padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px',
              }}>
                ⚠️ {submitError}
              </div>
            )}

            <form onSubmit={handleCreateOrder}>
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ marginBottom: 0 }}>Nama Customer / Perusahaan</label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewCustomer(!isNewCustomer);
                      setSubmitError('');
                    }}
                    style={{
                      background: isNewCustomer ? '#f1f5f9' : '#eff6ff',
                      color: isNewCustomer ? '#475569' : '#1d4ed8',
                      border: `1px solid ${isNewCustomer ? '#cbd5e1' : '#bfdbfe'}`,
                      borderRadius: '6px',
                      padding: '4px 10px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {isNewCustomer ? '← Pilih dari Daftar' : '+ Customer Baru (Input Manual)'}
                  </button>
                </div>

                {!isNewCustomer ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ position: 'relative' }}>
                      <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Cari nama customer / perusahaan..."
                        value={customerSearch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomerSearch(val);
                          const matched = customers.filter((c) =>
                            c.name.toLowerCase().includes(val.toLowerCase())
                          );
                          if (matched.length > 0 && !matched.some((c) => c.id === formData.customer_id)) {
                            setFormData({ ...formData, customer_id: matched[0].id });
                          }
                        }}
                        style={{ paddingLeft: '34px', fontSize: '13px', background: '#f8fafc' }}
                      />
                    </div>
                    <select
                      className="form-control"
                      value={formData.customer_id}
                      onChange={(e) => {
                        setFormData({ ...formData, customer_id: Number(e.target.value) });
                      }}
                      required
                    >
                      {customers.length === 0 && (
                        <option value={0} disabled>Memuat data customer...</option>
                      )}
                      {(() => {
                        const filteredCust = customers.filter((c) =>
                          c.name.toLowerCase().includes(customerSearch.toLowerCase())
                        );
                        if (customers.length > 0 && filteredCust.length === 0) {
                          return <option value={0} disabled>Customer tidak ditemukan — klik "+ Customer Baru"</option>;
                        }
                        return filteredCust.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ));
                      })()}
                    </select>
                  </div>
                ) : (
                  <div style={{
                    background: '#f8fafc', padding: '12px', borderRadius: '10px',
                    border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: '10px'
                  }}>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Ketik Nama Customer / Perusahaan Baru *"
                      value={newCustomer.name}
                      onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                      required
                    />
                    <div className="form-row-compact">
                      <select
                        className="form-control"
                        value={newCustomer.type}
                        onChange={(e) => setNewCustomer({ ...newCustomer, type: e.target.value })}
                      >
                        <option value="PT">PT (Perseroan Terbatas)</option>
                        <option value="CV">CV</option>
                        <option value="Perorangan">Perorangan</option>
                        <option value="Instansi">Instansi</option>
                      </select>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="No. Telepon / WA Customer"
                        value={newCustomer.phone}
                        onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                      />
                    </div>
                    <small style={{ color: '#64748b', fontSize: '11px' }}>
                      Customer baru akan otomatis tersimpan ke Master Pelanggan saat pesanan disimpan.
                    </small>
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Nomor Referensi PO / Kontak</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Contoh: PO-PSR/09/2026 atau Telepon"
                  value={formData.po_reference}
                  onChange={(e) => setFormData({ ...formData, po_reference: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Tanggal Mulai Kerja</label>
                  <input
                    type="date"
                    className="form-control"
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Jam Mulai Kerja (WIB)</label>
                  <input
                    type="time"
                    className="form-control"
                    value={formData.start_time}
                    onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Jenis Durasi</label>
                  <select
                    className="form-control"
                    value={formData.rental_duration_type}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({
                        ...formData,
                        rental_duration_type: val,
                        duration_value: val ? (formData.duration_value || 1) : '',
                      });
                    }}
                    required
                  >
                    <option value="">-- Pilih Jenis Durasi --</option>
                    <option value="JAM">Jam (Shift)</option>
                    <option value="HARI">Harian</option>
                    <option value="BULAN">Bulanan</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>
                    Lama Durasi{' '}
                    {formData.rental_duration_type && (
                      <span style={{ color: '#2563eb', fontWeight: 700 }}>
                        ({formData.rental_duration_type === 'JAM' ? 'Jam' : formData.rental_duration_type === 'HARI' ? 'Hari' : 'Bulan'})
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    min={1}
                    className="form-control"
                    value={formData.duration_value}
                    onChange={(e) => setFormData({ ...formData, duration_value: e.target.value === '' ? '' : Number(e.target.value) })}
                    disabled={!formData.rental_duration_type}
                    placeholder={!formData.rental_duration_type ? 'Pilih jenis durasi dahulu...' : 'Masukkan angka durasi'}
                    style={!formData.rental_duration_type ? { background: '#f1f5f9', cursor: 'not-allowed', color: '#94a3b8' } : undefined}
                    required
                  />
                </div>
              </div>

              {(() => {
                const est = computeEstimatedEnd(
                  formData.start_date,
                  formData.start_time,
                  formData.rental_duration_type,
                  formData.duration_value
                );
                if (!est) return null;
                return (
                  <div style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    marginBottom: '16px',
                    fontSize: '12.5px',
                    color: '#1e40af',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap'
                  }}>
                    <Clock size={15} />
                    <span>
                      <strong>Otomatis Terhitung Selesai (End Date):</strong>{' '}
                      {est.endDate} • Pukul <strong>{est.endTime} WIB</strong>
                    </span>
                  </div>
                );
              })()}

              <div className="form-row">
                <div className="form-group">
                  <label>Unit Forklift Dialokasikan</label>
                  <select 
                    className="form-control"
                    value={formData.unit_id}
                    onChange={(e) => {
                      const selectedId = Number(e.target.value);
                      const chosenUnit = units.find(u => u.id === selectedId);
                      setFormData({
                        ...formData,
                        unit_id: selectedId,
                        required_capacity_ton: chosenUnit ? chosenUnit.capacity_ton : formData.required_capacity_ton,
                      });
                    }}
                    required
                  >
                    {units.length === 0 ? (
                      <option value={0} disabled>Memuat data unit...</option>
                    ) : (
                      <option value={0} disabled>-- Pilih Unit Forklift Ready --</option>
                    )}
                    {units.map((u) => {
                      const isCurrentOrderUnit = editingOrderId !== null && u.id === originalUnitId;
                      const isSelectable = u.status === 'AVAILABLE' || isCurrentOrderUnit;
                      const statusLabel = u.status === 'AVAILABLE'
                        ? 'READY'
                        : isCurrentOrderUnit
                        ? 'UNIT PESANAN SAAT INI'
                        : u.status === 'RENTED'
                        ? 'TIDAK READY - SEDANG DISEWA'
                        : u.status === 'MAINTENANCE'
                        ? 'TIDAK READY - PERAWATAN'
                        : `TIDAK READY - ${u.status}`;
                      return (
                        <option
                          key={u.id}
                          value={u.id}
                          disabled={!isSelectable}
                          style={{
                            color: isSelectable ? '#15803d' : '#dc2626',
                            backgroundColor: isSelectable ? '#ffffff' : '#fef2f2',
                            fontWeight: 600,
                          }}
                        >
                          {u.unit_code} - {u.brand} {u.capacity_ton}T ({statusLabel})
                        </option>
                      );
                    })}
                  </select>
                  <small style={{ display: 'block', marginTop: '4px', fontSize: '11px', color: '#dc2626' }}>
                    * Unit berwarna merah sedang disewa/perawatan dan tidak dapat dipilih.
                  </small>
                </div>
                <div className="form-group">
                  <label>Kapasitas Berat Forklift (Ton)</label>
                  <select 
                    className="form-control"
                    value={formData.required_capacity_ton}
                    onChange={(e) => setFormData({ ...formData, required_capacity_ton: Number(e.target.value) })}
                  >
                    <option value={2.5}>2.5 Ton (Indoor / Listrik)</option>
                    <option value={3.0}>3.0 Ton (Standard Diesel)</option>
                    <option value={5.0}>5.0 Ton (Medium Heavy)</option>
                    <option value={7.0}>7.0 Ton (Heavy Duty)</option>
                    <option value={10.0}>10.0 Ton (Extra Heavy)</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Alamat Lengkap Lokasi Proyek</label>
                <textarea 
                  className="form-control" 
                  rows={2}
                  placeholder="Kawasan Industri, Dermaga, atau Nama Gudang Tujuan"
                  value={formData.project_location}
                  onChange={(e) => setFormData({ ...formData, project_location: e.target.value })}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>PIC / Penerima di Lapangan</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="Nama Penanggung Jawab Lapangan"
                    value={formData.location_pic_name}
                    onChange={(e) => setFormData({ ...formData, location_pic_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Total Kesepakatan Biaya Sewa (Rp)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    value={priceDisplay}
                    onChange={handlePriceChange}
                    placeholder="Contoh: 1.500.000"
                    style={{ fontWeight: 600 }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
                <button 
                  type="button" 
                  className="btn-secondary" 
                  onClick={() => setShowModal(false)}
                  disabled={isSubmitting}
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : editingOrderId !== null
                    ? 'Simpan Perubahan'
                    : 'Simpan Pesanan ke Sistem'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

