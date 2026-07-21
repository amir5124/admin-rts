// app/(tabs)/index.tsx
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';

// ========== KONFIGURASI API ==========
const API_BASE_URL = 'https://api.siappgo.id';
const API_VERSION = '/api/v1';

// ========== TYPE DEFINITIONS ==========
interface DashboardStats {
  overview: {
    total_orders: number;
    total_revenue: number;
    avg_order_value: number;
    total_payment_success?: number;
    total_payment_pending?: number;
  };
  by_status: Array<{
    status: string;
    total: number;
    total_amount: number;
  }>;
  by_payment_status?: Array<{
    status: string;
    total: number;
    total_amount: number;
  }>;
  monthly: Array<{
    month: string;
    total_orders: number;
    total_revenue: number;
    completed_orders: number;
    payment_success?: number;
  }>;
}

interface OrderDetail {
  id: number;
  order_code: string;
  status: string;
  total_amount: number;
  transport_fee: number;
  admin_fee: number;
  scheduled_at: string;
  note: string;
  duration: number;
  customer: {
    id: number;
    name: string;
    phone: string;
    email: string;
    profile_pic: string | null;
  };
  mitra: {
    id: number;
    name: string;
    phone: string;
    email: string;
    profile_pic: string | null;
    rating: number;
    is_verified: boolean;
    specialization: string[];
  } | null;
  service: {
    id: number;
    name: string;
    description: string;
  };
  location: {
    address_google: string;
    address_detail: string;
    latitude: number | null;
    longitude: number | null;
  };
  payment: {
    id: number;
    partner_reff: string;
    external_id: string;
    method: string;
    status: string;
    amount: number;
    fee_admin: number;
    expired_at: string;
    paid_at: string;
    created_at: string;
    virtual_account?: {
      bank_code: string;
      bank_name: string;
      va_number: string;
    };
    qris?: {
      qris_url: string;
    };
  } | null;
  confirmed_at_mitra: string | null;
  confirmed_at_customer: string | null;
  created_at: string;
  updated_at: string;
}

interface RecentOrder {
  id: number;
  order_code: string;
  status: string;
  total_amount: number;
  created_at: string;
  scheduled_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string;
  mitra_name: string;
  mitra_email: string;
  mitra_phone?: string;
  payment_method?: string;
  payment_status?: string;
  expired_at?: string;
}

// ========== FUNGSI API HELPER ==========
const getToken = async (): Promise<string | null> => {
  try {
    const token = await AsyncStorage.getItem('user_token');
    return token;
  } catch (error) {
    console.error('Error getting token:', error);
    return null;
  }
};

const apiRequest = async (endpoint: string, options: any = {}): Promise<any> => {
  const url = `${API_BASE_URL}${API_VERSION}${endpoint}`;
  const token = await getToken();

  const headers: any = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config: any = {
    ...options,
    headers,
  };

  if (options.body && typeof options.body === 'object') {
    config.body = JSON.stringify(options.body);
  }

  try {
    console.log(`📡 API Request: ${options.method || 'GET'} ${url}`);

    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
      if (response.status === 401) {
        await AsyncStorage.removeItem('user_token');
        await AsyncStorage.removeItem('user_data');
        throw new Error('Session expired. Please login again.');
      }
      throw new Error(data.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    return data;
  } catch (error: any) {
    console.error(`❌ API Error:`, error.message);
    throw error;
  }
};

// ========== API FUNCTIONS ==========
const getOrderStatistics = async (): Promise<any> => {
  return apiRequest('/orders/statistics', { method: 'GET' });
};

const getAllOrders = async (params: { page?: number; limit?: number } = {}): Promise<any> => {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.append('page', String(params.page));
  if (params.limit) queryParams.append('limit', String(params.limit));

  const queryString = queryParams.toString();
  const endpoint = `/orders/all${queryString ? `?${queryString}` : ''}`;

  return apiRequest(endpoint, { method: 'GET' });
};

const getOrderById = async (id: number): Promise<any> => {
  return apiRequest(`/orders/${id}`, { method: 'GET' });
};

// ========== HELPER FUNCTIONS ==========
const formatCurrency = (amount: any): string => {
  if (amount === null || amount === undefined) return 'Rp 0';
  let numAmount: number;
  if (typeof amount === 'string') {
    numAmount = parseFloat(amount);
  } else if (typeof amount === 'number') {
    numAmount = amount;
  } else {
    numAmount = 0;
  }
  if (isNaN(numAmount) || numAmount === 0) return 'Rp 0';
  return `Rp ${numAmount.toLocaleString('id-ID')}`;
};

const formatDate = (dateString: string): string => {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
};

const formatDateOnly = (dateString: string): string => {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '-';
  }
};

const isPaymentExpired = (expiredAt: string): boolean => {
  if (!expiredAt) return false;
  return new Date() > new Date(expiredAt);
};

const getActualPaymentStatus = (paymentStatus: string, expiredAt: string): string => {
  if (paymentStatus === 'PENDING' && isPaymentExpired(expiredAt)) return 'EXPIRED';
  return paymentStatus;
};

const getStatusText = (status: string): string => {
  const texts: Record<string, string> = {
    pending_payment: 'Menunggu Bayar',
    pending: 'Pending',
    paid: 'Dibayar',
    otw: 'Dalam Perjalanan',
    ongoing: 'Sedang Berlangsung',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
    released: 'Dana Dicairkan',
    PENDING: 'Menunggu Bayar',
    SUCCESS: 'Pembayaran Berhasil',
    EXPIRED: 'Kadaluarsa',
    FAILED: 'Pembayaran Gagal',
  };
  return texts[status] || status;
};

const getStatusColor = (status: string): string => {
  const colors: Record<string, string> = {
    pending_payment: '#FF3B30',
    pending: '#FF9500',
    paid: '#34C759',
    otw: '#5856D6',
    ongoing: '#007AFF',
    completed: '#34C759',
    cancelled: '#8E8E93',
    released: '#AF52DE',
    PENDING: '#FF9500',
    SUCCESS: '#34C759',
    EXPIRED: '#8E8E93',
    FAILED: '#FF3B30',
  };
  return colors[status] || '#8E8E93';
};

// ========== MAIN COMPONENT ==========
export default function DashboardScreen() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const statsResponse = await getOrderStatistics();
      if (statsResponse.success && statsResponse.data) {
        setStats(statsResponse.data);
      }

      const ordersResponse = await getAllOrders({ page: 1, limit: 10 });
      if (ordersResponse.success && ordersResponse.data) {
        const orders = (ordersResponse.data.orders || []).map((order: RecentOrder) => ({
          ...order,
          total_amount: parseFloat(String(order.total_amount)) || 0,
        }));
        setRecentOrders(orders);
      }
    } catch (error: any) {
      console.error('Error fetching dashboard:', error);
      Alert.alert('Error', error.message || 'Gagal memuat data dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDashboardData();
  }, []);

  const viewOrderDetail = async (orderId: number) => {
    setDetailLoading(true);
    setModalVisible(true);
    try {
      const response = await getOrderById(orderId);
      if (response.success && response.data) {
        setSelectedOrder({
          ...response.data,
          total_amount: parseFloat(response.data.total_amount) || 0,
          transport_fee: parseFloat(response.data.transport_fee) || 0,
          admin_fee: parseFloat(response.data.admin_fee) || 0,
        });
      } else {
        Alert.alert('Error', response.message || 'Gagal memuat detail order');
        setModalVisible(false);
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Gagal memuat detail order');
      setModalVisible(false);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // ========== SUB COMPONENTS ==========

  const StatCard = ({
    title,
    value,
    icon,
    color,
  }: {
    title: string;
    value: string | number;
    icon: string;
    color: string;
  }) => (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={styles.statCardLeft}>
        <Ionicons name={icon as any} size={32} color={color} />
      </View>
      <View style={styles.statCardRight}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </View>
    </View>
  );

  // ✅ PERUBAHAN: kartu tidak lagi seluruhnya clickable,
  //    ada tombol eksplisit "Lihat Detail" di bagian bawah kartu
  const RecentOrderCard = ({
    order,
    onPress,
  }: {
    order: RecentOrder;
    onPress: () => void;
  }) => {
    let displayPaymentStatus = order.payment_status || '';
    let isExpired = false;

    if (order.payment_status === 'PENDING' && order.expired_at) {
      isExpired = isPaymentExpired(order.expired_at);
      if (isExpired) displayPaymentStatus = 'EXPIRED';
    }

    return (
      <View style={styles.recentOrderCard}>
        {/* Header */}
        <View style={styles.recentOrderHeader}>
          <View>
            <Text style={styles.orderCode}>{order.order_code}</Text>
            <Text style={styles.orderDate}>{formatDateOnly(order.created_at)}</Text>
          </View>
          <View style={[styles.orderStatusBadge, { backgroundColor: getStatusColor(order.status) }]}>
            <Text style={styles.orderStatusText}>{getStatusText(order.status)}</Text>
          </View>
        </View>

        {/* Body */}
        <View style={styles.recentOrderBody}>
          <View style={styles.infoRow}>
            <Ionicons name="person-outline" size={14} color="#666" />
            <Text style={styles.infoLabel}>Customer:</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{order.customer_name || '-'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="medkit-outline" size={14} color="#666" />
            <Text style={styles.infoLabel}>Mitra:</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{order.mitra_name || '-'}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="cash-outline" size={14} color="#666" />
            <Text style={styles.infoLabel}>Total:</Text>
            <Text style={[styles.infoValue, styles.orderAmount]}>{formatCurrency(order.total_amount)}</Text>
          </View>

          {order.payment_method && (
            <View style={styles.infoRow}>
              <Ionicons name="card-outline" size={14} color="#666" />
              <Text style={styles.infoLabel}>Metode Bayar:</Text>
              <Text style={styles.infoValue}>{order.payment_method}</Text>
            </View>
          )}

          {displayPaymentStatus ? (
            <View style={styles.infoRow}>
              <Ionicons name="time-outline" size={14} color="#666" />
              <Text style={styles.infoLabel}>Status Bayar:</Text>
              <View style={[styles.paymentStatusBadge, { backgroundColor: getStatusColor(displayPaymentStatus) }]}>
                <Text style={styles.paymentStatusText}>{getStatusText(displayPaymentStatus)}</Text>
              </View>
            </View>
          ) : null}

          {isExpired && (
            <View style={styles.expiredWarningInline}>
              <Ionicons name="alert-circle" size={12} color="#FF3B30" />
              <Text style={styles.expiredWarningInlineText}>Pembayaran telah kadaluarsa</Text>
            </View>
          )}
        </View>

        {/* ✅ TOMBOL LIHAT DETAIL */}
        <TouchableOpacity style={styles.detailButton} onPress={onPress} activeOpacity={0.8}>
          <Ionicons name="eye-outline" size={15} color="#FFF" />
          <Text style={styles.detailButtonText}>Lihat Detail</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const OrderDetailModal = () => (
    <Modal
      animationType="slide"
      transparent={true}
      visible={modalVisible}
      onRequestClose={() => setModalVisible(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Detail Pesanan</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          {detailLoading ? (
            <View style={styles.modalLoading}>
              <ActivityIndicator size="large" color="#FF3B30" />
              <Text style={styles.modalLoadingText}>Memuat detail pesanan...</Text>
            </View>
          ) : selectedOrder ? (
            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
              {/* Order Header */}
              <View style={styles.detailSection}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Kode Pesanan</Text>
                  <Text style={styles.detailValueBold}>{selectedOrder.order_code}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Status</Text>
                  <View style={[styles.orderStatusBadge, { backgroundColor: getStatusColor(selectedOrder.status), alignSelf: 'flex-start' }]}>
                    <Text style={styles.orderStatusText}>{getStatusText(selectedOrder.status)}</Text>
                  </View>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Tanggal Order</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedOrder.created_at)}</Text>
                </View>
              </View>

              {/* Customer Info */}
              <View style={styles.detailSection}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="person-outline" size={18} /> Informasi Customer
                </Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Nama</Text>
                  <Text style={styles.detailValue}>{selectedOrder.customer.name || '-'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Email</Text>
                  <Text style={styles.detailValue}>{selectedOrder.customer.email || '-'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Telepon</Text>
                  <Text style={styles.detailValue}>{selectedOrder.customer.phone || '-'}</Text>
                </View>
              </View>

              {/* Mitra Info */}
              {selectedOrder.mitra && (
                <View style={styles.detailSection}>
                  <Text style={styles.sectionTitle}>
                    <Ionicons name="medkit-outline" size={18} /> Informasi Mitra
                  </Text>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Nama</Text>
                    <Text style={styles.detailValue}>{selectedOrder.mitra.name || '-'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Email</Text>
                    <Text style={styles.detailValue}>{selectedOrder.mitra.email || '-'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Telepon</Text>
                    <Text style={styles.detailValue}>{selectedOrder.mitra.phone || '-'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Rating</Text>
                    <Text style={styles.detailValue}>⭐ {selectedOrder.mitra.rating?.toFixed(1) || '0'}</Text>
                  </View>
                </View>
              )}

              {/* Service Info */}
              <View style={styles.detailSection}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="briefcase-outline" size={18} /> Informasi Layanan
                </Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Layanan</Text>
                  <Text style={styles.detailValue}>{selectedOrder.service.name || '-'}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Durasi</Text>
                  <Text style={styles.detailValue}>{selectedOrder.duration} menit</Text>
                </View>
                {selectedOrder.note ? (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Catatan</Text>
                    <Text style={styles.detailValue}>{selectedOrder.note}</Text>
                  </View>
                ) : null}
              </View>

              {/* Location Info */}
              <View style={styles.detailSection}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="location-outline" size={18} /> Lokasi
                </Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Alamat</Text>
                  <Text style={styles.detailValue}>{selectedOrder.location.address_google || '-'}</Text>
                </View>
                {selectedOrder.location.address_detail ? (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Detail</Text>
                    <Text style={styles.detailValue}>{selectedOrder.location.address_detail}</Text>
                  </View>
                ) : null}
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Jadwal</Text>
                  <Text style={styles.detailValue}>{formatDate(selectedOrder.scheduled_at)}</Text>
                </View>
              </View>

              {/* Payment Info */}
              <View style={styles.detailSection}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="cash-outline" size={18} /> Informasi Pembayaran
                </Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Total Bayar</Text>
                  <Text style={[styles.detailValue, styles.orderAmount]}>{formatCurrency(selectedOrder.total_amount)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Biaya Transport</Text>
                  <Text style={styles.detailValue}>{formatCurrency(selectedOrder.transport_fee)}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Biaya Admin</Text>
                  <Text style={styles.detailValue}>{formatCurrency(selectedOrder.admin_fee)}</Text>
                </View>

                {selectedOrder.payment && (
                  <>
                    <View style={styles.divider} />
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Metode</Text>
                      <Text style={styles.detailValue}>{selectedOrder.payment.method || '-'}</Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Status Bayar</Text>
                      <View style={[styles.orderStatusBadge, {
                        backgroundColor: getStatusColor(
                          getActualPaymentStatus(selectedOrder.payment.status, selectedOrder.payment.expired_at)
                        ),
                        alignSelf: 'flex-start',
                      }]}>
                        <Text style={styles.orderStatusText}>
                          {getStatusText(
                            getActualPaymentStatus(selectedOrder.payment.status, selectedOrder.payment.expired_at)
                          )}
                        </Text>
                      </View>
                    </View>

                    {selectedOrder.payment.status === 'PENDING' && isPaymentExpired(selectedOrder.payment.expired_at) && (
                      <View style={styles.expiredWarning}>
                        <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                        <Text style={styles.expiredWarningText}>Pembayaran telah kadaluarsa.</Text>
                      </View>
                    )}

                    {selectedOrder.payment.virtual_account && (
                      <>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>Bank</Text>
                          <Text style={styles.detailValue}>{selectedOrder.payment.virtual_account.bank_name}</Text>
                        </View>
                        <View style={styles.detailRow}>
                          <Text style={styles.detailLabel}>Nomor VA</Text>
                          <Text style={[styles.detailValue, styles.vaNumber]}>{selectedOrder.payment.virtual_account.va_number}</Text>
                        </View>
                      </>
                    )}

                    {selectedOrder.payment.qris && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>QRIS</Text>
                        <TouchableOpacity
                          style={styles.qrisLink}
                          onPress={() => {
                            if (selectedOrder.payment?.qris?.qris_url) {
                              Linking.openURL(selectedOrder.payment.qris.qris_url);
                            }
                          }}
                        >
                          <Text style={styles.qrisLinkText}>Lihat QR Code</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Kadaluarsa</Text>
                      <Text style={[
                        styles.detailValue,
                        selectedOrder.payment.status === 'PENDING' &&
                        isPaymentExpired(selectedOrder.payment.expired_at) &&
                        styles.expiredText,
                      ]}>
                        {formatDate(selectedOrder.payment.expired_at)}
                        {selectedOrder.payment.status === 'PENDING' &&
                          isPaymentExpired(selectedOrder.payment.expired_at) &&
                          ' (Kadaluarsa)'}
                      </Text>
                    </View>

                    {selectedOrder.payment.paid_at ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Dibayar Pada</Text>
                        <Text style={styles.detailValue}>{formatDate(selectedOrder.payment.paid_at)}</Text>
                      </View>
                    ) : null}
                  </>
                )}
              </View>

              {/* Confirmations */}
              <View style={styles.detailSection}>
                <Text style={styles.sectionTitle}>
                  <Ionicons name="checkmark-circle-outline" size={18} /> Konfirmasi
                </Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Konfirmasi Mitra</Text>
                  <Text style={styles.detailValue}>
                    {selectedOrder.confirmed_at_mitra
                      ? formatDate(selectedOrder.confirmed_at_mitra)
                      : 'Belum dikonfirmasi'}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Konfirmasi Customer</Text>
                  <Text style={styles.detailValue}>
                    {selectedOrder.confirmed_at_customer
                      ? formatDate(selectedOrder.confirmed_at_customer)
                      : 'Belum dikonfirmasi'}
                  </Text>
                </View>
              </View>
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );

  // ========== RENDER ==========

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF3B30" />
        <Text style={styles.loadingText}>Memuat dashboard...</Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#FF3B30']}
            tintColor="#FF3B30"
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.welcomeText}>Dashboard Admin</Text>
          <Text style={styles.subtitle}>Ringkasan data pesanan</Text>
        </View>

        {/* Stat Cards */}
        <View style={styles.statsGrid}>
          <StatCard title="Total Pesanan" value={stats?.overview?.total_orders || 0} icon="receipt-outline" color="#FF3B30" />
          <StatCard title="Total Pendapatan" value={formatCurrency(stats?.overview?.total_revenue || 0)} icon="cash-outline" color="#FF3B30" />
          <StatCard title="Rata-rata Order" value={formatCurrency(stats?.overview?.avg_order_value || 0)} icon="bar-chart-outline" color="#FF3B30" />
          <StatCard title="Pembayaran Sukses" value={formatCurrency(stats?.overview?.total_payment_success || 0)} icon="checkmark-circle-outline" color="#34C759" />
        </View>

        {/* Status Breakdown */}
        {stats?.by_status && stats.by_status.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Status Pesanan</Text>
            <View style={styles.statusContainer}>
              {stats.by_status.map((item, index) => (
                <View key={index} style={styles.statusItem}>
                  <View style={[styles.statusDot, { backgroundColor: getStatusColor(item.status) }]} />
                  <Text style={styles.statusLabel}>{getStatusText(item.status)}</Text>
                  <Text style={styles.statusCount}>{item.total}</Text>
                  <Text style={styles.statusAmount}>{formatCurrency(item.total_amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Payment Status Breakdown */}
        {stats?.by_payment_status && stats.by_payment_status.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Status Pembayaran</Text>
            <View style={styles.statusContainer}>
              {stats.by_payment_status.map((item, index) => (
                <View key={index} style={styles.statusItem}>
                  <View style={[styles.statusDot, { backgroundColor: getStatusColor(item.status) }]} />
                  <Text style={styles.statusLabel}>{getStatusText(item.status)}</Text>
                  <Text style={styles.statusCount}>{item.total}</Text>
                  <Text style={styles.statusAmount}>{formatCurrency(item.total_amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Orders */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pesanan Terbaru</Text>
          {recentOrders.length > 0 ? (
            recentOrders.map((order) => (
              <RecentOrderCard
                key={order.id}
                order={order}
                onPress={() => viewOrderDetail(order.id)}
              />
            ))
          ) : (
            <View style={styles.emptyOrders}>
              <Text style={styles.emptyText}>Belum ada pesanan</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <OrderDetailModal />
    </>
  );
}

// ========== STYLES ==========
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },
  header: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  welcomeText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#000',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  statsGrid: {
    padding: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    width: '48%',
  },
  statCardLeft: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 45,
  },
  statCardRight: {
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  statTitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginTop: 16,
    padding: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E5EA',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginBottom: 16,
  },
  statusContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F2F7',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  statusLabel: {
    flex: 2,
    fontSize: 14,
    color: '#333',
  },
  statusCount: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginRight: 12,
  },
  statusAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF3B30',
  },

  // ✅ recentOrderCard sekarang pakai View biasa (bukan TouchableOpacity)
  recentOrderCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  recentOrderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  orderCode: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF3B30',
  },
  orderDate: {
    fontSize: 11,
    color: '#999',
    marginTop: 2,
  },
  orderStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  orderStatusText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '600',
  },
  recentOrderBody: {
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#666',
    marginLeft: 6,
    marginRight: 4,
    width: 85,
  },
  infoValue: {
    fontSize: 13,
    color: '#333',
    flex: 1,
  },
  orderAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FF3B30',
  },
  paymentStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 4,
  },
  paymentStatusText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '600',
  },
  expiredWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFE5E5',
    padding: 8,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  expiredWarningText: {
    fontSize: 12,
    color: '#FF3B30',
    flex: 1,
  },
  expiredWarningInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  expiredWarningInlineText: {
    fontSize: 11,
    color: '#FF3B30',
  },
  expiredText: {
    color: '#FF3B30',
    fontWeight: '600',
  },

  // ✅ Style tombol Lihat Detail
  detailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    paddingVertical: 10,
    marginTop: 12,
  },
  detailButtonText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },

  emptyOrders: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F2F7',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
  modalLoading: {
    padding: 40,
    alignItems: 'center',
    gap: 12,
  },
  modalLoadingText: {
    fontSize: 14,
    color: '#666',
  },
  modalScroll: {
    padding: 16,
  },
  detailSection: {
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F2F7',
  },
  detailRow: {
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 12,
    color: '#999',
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 14,
    color: '#333',
  },
  detailValueBold: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FF3B30',
  },
  vaNumber: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E5EA',
    marginVertical: 12,
  },
  qrisLink: {
    marginTop: 4,
  },
  qrisLinkText: {
    fontSize: 14,
    color: '#007AFF',
    textDecorationLine: 'underline',
  },
});