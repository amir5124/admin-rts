// src/utils/api.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

// ========== TYPE DEFINITIONS ==========

export interface ApiResponse<T = any> {
    success: boolean;
    message: string;
    data: T;
}

export interface User {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'user' | 'mitra' | 'admin';
    profile_pic?: string;
}

export interface MitraRegistration {
    user_id: number;
    name: string;
    email: string;
    phone: string;
    profile_pic: string | null;
    specialization: string[];
    certificate_url: string | null;
    is_verified: number;
    address: string;
    address_latitude: number;
    address_longitude: number;
    service_radius_km: number;
    working_days: string[];
    working_start: string;
    working_end: string;
    bank_name: string;
    bank_account_number: string;
    bank_account_name: string;
    mitra_registered_at: string;
    total_orders?: number;
    avg_rating?: number;
}

export interface Order {
    id: number;
    order_number: string;
    customer_id: number;
    mitra_id: number;
    service_id: number;
    status: string;
    total_amount: number;
    scheduled_at: string;
    created_at: string;
}

export interface Service {
    id: number;
    name: string;
    description: string;
    price: number;
    duration: number;
    category: string;
}

export interface Review {
    id: number;
    order_id: number;
    customer_id: number;
    mitra_id: number;
    rating: number;
    comment: string;
    created_at: string;
}

export interface PaymentIntent {
    clientSecret: string;
    amount: number;
    currency: string;
}

// ========== KONFIGURASI ==========

const API_BASE_URL = 'https://api.siappgo.id';
const API_VERSION = '/api/v1';

// ========== HELPER FUNCTIONS ==========

const getToken = async (): Promise<string | null> => {
    try {
        const token = await AsyncStorage.getItem('user_token');
        return token;
    } catch (error) {
        console.error('Error getting token:', error);
        return null;
    }
};

export const getUserData = async (): Promise<User | null> => {
    try {
        const userData = await AsyncStorage.getItem('user_data');
        return userData ? JSON.parse(userData) : null;
    } catch (error) {
        console.error('Error getting user data:', error);
        return null;
    }
};

// ========== FUNGSI UTAMA API REQUEST ==========

interface RequestOptions extends RequestInit {
    body?: any;
}

const apiRequest = async <T = any>(
    endpoint: string,
    options: RequestOptions = {}
): Promise<ApiResponse<T>> => {
    const url = `${API_BASE_URL}${API_VERSION}${endpoint}`;
    const token = await getToken();

    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...options.headers as Record<string, string>,
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const config: RequestInit = {
        ...options,
        headers,
    };

    if (options.body && typeof options.body === 'object') {
        config.body = JSON.stringify(options.body);
    }

    try {
        console.log(`📡 API Request: ${options.method || 'GET'} ${url}`);
        if (options.body) {
            console.log(`📦 Request Body:`, options.body);
        }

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

        console.log(`✅ API Success: ${endpoint}`);
        return data as ApiResponse<T>;

    } catch (error: any) {
        console.error(`❌ API Error [${endpoint}]:`, error.message);
        throw error;
    }
};

// ========== HTTP METHOD WRAPPERS ==========

const api = {
    get: <T = any>(endpoint: string): Promise<ApiResponse<T>> => {
        return apiRequest<T>(endpoint, { method: 'GET' });
    },

    post: <T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> => {
        return apiRequest<T>(endpoint, { method: 'POST', body });
    },

    put: <T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> => {
        return apiRequest<T>(endpoint, { method: 'PUT', body });
    },

    delete: <T = any>(endpoint: string): Promise<ApiResponse<T>> => {
        return apiRequest<T>(endpoint, { method: 'DELETE' });
    },

    patch: <T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> => {
        return apiRequest<T>(endpoint, { method: 'PATCH', body });
    },
};

// ========== ORDER APIS ==========

export const getOrdersByCustomer = async (customerId: number | string): Promise<ApiResponse<Order[]>> => {
    if (!customerId) {
        throw new Error('Customer ID is required');
    }
    return apiRequest(`/orders/customer/${customerId}`, { method: 'GET' });
};

export const createOrder = async (orderData: Partial<Order>): Promise<ApiResponse<Order>> => {
    return apiRequest('/orders', { method: 'POST', body: orderData });
};

export const getAllOrders = async (params: Record<string, any> = {}): Promise<ApiResponse<Order[]>> => {
    const queryParams = new URLSearchParams();
    Object.keys(params).forEach(key => {
        if (params[key]) {
            queryParams.append(key, params[key]);
        }
    });
    const queryString = queryParams.toString();
    const endpoint = `/orders/all${queryString ? `?${queryString}` : ''}`;
    return apiRequest(endpoint, { method: 'GET' });
};

export const getOrderStatistics = async (): Promise<ApiResponse<any>> => {
    return apiRequest('/orders/statistics', { method: 'GET' });
};

export const updateOrderStatus = async (orderId: number, status: string): Promise<ApiResponse<Order>> => {
    return apiRequest(`/orders/${orderId}/status`, { method: 'PUT', body: { status } });
};

export const getOrderById = async (orderId: number | string): Promise<ApiResponse<Order>> => {
    return apiRequest(`/orders/${orderId}`, { method: 'GET' });
};

export const cancelOrder = async (orderId: number | string, reason: string): Promise<ApiResponse<Order>> => {
    return apiRequest(`/orders/${orderId}/cancel`, { method: 'POST', body: { reason } });
};

// ========== AUTH APIS ==========

export const login = async (email: string, password: string): Promise<ApiResponse<{ token: string; user: User }>> => {
    const response = await apiRequest<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: { email, password },
    });

    if (response.success && response.data) {
        if (response.data.token) {
            await AsyncStorage.setItem('user_token', response.data.token);
        }
        if (response.data.user) {
            await AsyncStorage.setItem('user_data', JSON.stringify(response.data.user));
        }
    }

    return response;
};

export const register = async (userData: Partial<User>): Promise<ApiResponse<User>> => {
    return apiRequest('/auth/register', { method: 'POST', body: userData });
};

export const getUserProfile = async (): Promise<ApiResponse<User>> => {
    return apiRequest('/auth/profile', { method: 'GET' });
};

export const updateUserProfile = async (profileData: Partial<User>): Promise<ApiResponse<User>> => {
    return apiRequest('/auth/profile', { method: 'PUT', body: profileData });
};

export const logout = async (): Promise<ApiResponse<null>> => {
    const response = await apiRequest('/auth/logout', { method: 'POST' });
    await AsyncStorage.removeItem('user_token');
    await AsyncStorage.removeItem('user_data');
    return response;
};

// ========== SERVICE APIS ==========

export const getServices = async (): Promise<ApiResponse<Service[]>> => {
    return apiRequest('/services', { method: 'GET' });
};

export const getServiceById = async (serviceId: number | string): Promise<ApiResponse<Service>> => {
    return apiRequest(`/services/${serviceId}`, { method: 'GET' });
};

export const getServicePrices = async (serviceId: number | string): Promise<ApiResponse<any[]>> => {
    return apiRequest(`/services/${serviceId}/prices`, { method: 'GET' });
};

// ========== MITRA APIS ==========

export const registerMitra = async (mitraData: Partial<MitraRegistration>): Promise<ApiResponse<MitraRegistration>> => {
    return apiRequest('/mitra/register', { method: 'POST', body: mitraData });
};

export const getMitraDetails = async (userId: number | string): Promise<ApiResponse<MitraRegistration>> => {
    return apiRequest(`/mitra/profile/${userId}`, { method: 'GET' });
};

export const updateMitraProfile = async (userId: number | string, profileData: Partial<MitraRegistration>): Promise<ApiResponse<MitraRegistration>> => {
    return apiRequest(`/mitra/profile/${userId}`, { method: 'PUT', body: profileData });
};

export const getAllTherapists = async (params: { verified?: boolean; online?: boolean } = {}): Promise<ApiResponse<MitraRegistration[]>> => {
    const queryParams = new URLSearchParams();
    if (params.verified !== undefined) queryParams.append('verified', String(params.verified));
    if (params.online !== undefined) queryParams.append('online', String(params.online));
    const queryString = queryParams.toString();
    const endpoint = `/mitra/therapists${queryString ? `?${queryString}` : ''}`;
    return apiRequest(endpoint, { method: 'GET' });
};

export const getTherapistsByService = async (serviceId: number | string): Promise<ApiResponse<MitraRegistration[]>> => {
    return apiRequest(`/mitra/therapists/service/${serviceId}`, { method: 'GET' });
};

export const getAvailableMitras = async (serviceId?: number | string, scheduledAt?: string): Promise<ApiResponse<MitraRegistration[]>> => {
    const queryParams = new URLSearchParams();
    if (serviceId) queryParams.append('service_id', String(serviceId));
    if (scheduledAt) queryParams.append('scheduled_at', scheduledAt);
    const queryString = queryParams.toString();
    return apiRequest(`/mitra/available${queryString ? `?${queryString}` : ''}`, { method: 'GET' });
};

export const checkMitraStatus = async (userId: number | string): Promise<ApiResponse<{ is_verified: number; is_online: boolean }>> => {
    return apiRequest(`/mitra/status/${userId}`, { method: 'GET' });
};

export const toggleMitraOnlineStatus = async (userId: number | string): Promise<ApiResponse<{ is_online: boolean }>> => {
    return apiRequest(`/mitra/toggle-online/${userId}`, { method: 'PATCH' });
};

export const checkMitraProfileCompleteness = async (userId: number | string): Promise<ApiResponse<{ completed: boolean; missing_fields: string[] }>> => {
    return apiRequest(`/mitra/check-profile/${userId}`, { method: 'GET' });
};

export const getMitraDashboard = async (userId: number | string): Promise<ApiResponse<any>> => {
    return apiRequest(`/mitra/dashboard/${userId}`, { method: 'GET' });
};

// ========== ADMIN MITRA APIS ==========

export const getAllMitraRegistrations = async (params: { status?: string; search?: string } = {}): Promise<ApiResponse<MitraRegistration[]>> => {
    const queryParams = new URLSearchParams();
    if (params.status && params.status !== 'all') {
        queryParams.append('status', params.status);
    }
    if (params.search) {
        queryParams.append('search', params.search);
    }
    const queryString = queryParams.toString();
    const endpoint = `/mitra/admin/registrations${queryString ? `?${queryString}` : ''}`;
    return apiRequest(endpoint, { method: 'GET' });
};

export const getMitraRegistrationDetail = async (userId: number | string): Promise<ApiResponse<MitraRegistration>> => {
    return apiRequest(`/mitra/admin/registrations/${userId}`, { method: 'GET' });
};

export const approveMitra = async (userId: number | string, isVerified: boolean): Promise<ApiResponse<{ is_verified: number }>> => {
    return apiRequest(`/mitra/admin/approve/${userId}`, {
        method: 'PUT',
        body: { is_verified: isVerified },
    });
};

export const deleteMitra = async (userId: number | string): Promise<ApiResponse<null>> => {
    return apiRequest(`/mitra/admin/delete/${userId}`, { method: 'DELETE' });
};

// ========== PAYMENT APIS ==========

export const getPaymentStatus = async (orderId: number | string): Promise<ApiResponse<any>> => {
    return apiRequest(`/payments/${orderId}`, { method: 'GET' });
};

export const retryPayment = async (orderId: number | string): Promise<ApiResponse<PaymentIntent>> => {
    return apiRequest(`/payments/${orderId}/retry`, { method: 'POST' });
};

export const createPaymentIntent = async (paymentData: { amount: number; orderId: number }): Promise<ApiResponse<PaymentIntent>> => {
    return apiRequest('/payments/create-intent', { method: 'POST', body: paymentData });
};

// ========== REVIEW APIS ==========

export const createReview = async (reviewData: Partial<Review>): Promise<ApiResponse<Review>> => {
    return apiRequest('/reviews', { method: 'POST', body: reviewData });
};

export const getReviewsByMitra = async (mitraId: number | string, params: { page?: number; limit?: number } = {}): Promise<ApiResponse<Review[]>> => {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', String(params.page));
    if (params.limit) queryParams.append('limit', String(params.limit));
    const queryString = queryParams.toString();
    const endpoint = `/reviews/mitra/${mitraId}${queryString ? `?${queryString}` : ''}`;
    return apiRequest(endpoint, { method: 'GET' });
};

export const getReviewsByCustomer = async (customerId: number | string): Promise<ApiResponse<Review[]>> => {
    return apiRequest(`/reviews/customer/${customerId}`, { method: 'GET' });
};

// ========== HELPER FUNCTIONS ==========

export const formatOrderStatus = (status: string): string => {
    const statusMap: Record<string, string> = {
        'pending_payment': 'Menunggu Pembayaran',
        'payment_success': 'Pembayaran Berhasil',
        'payment_failed': 'Pembayaran Gagal',
        'waiting_confirmation': 'Menunggu Konfirmasi',
        'confirmed': 'Dikonfirmasi',
        'accepted': 'Diterima',
        'otw': 'Dalam Perjalanan',
        'ongoing': 'Sedang Berlangsung',
        'completed': 'Selesai',
        'cancelled': 'Dibatalkan',
        'expired': 'Kadaluarsa',
        'refunded': 'Dikembalikan',
    };
    return statusMap[status] || status;
};

export const getOrderStatusColor = (status: string): string => {
    const colorMap: Record<string, string> = {
        'pending_payment': '#FFA500',
        'payment_success': '#34C759',
        'payment_failed': '#FF3B30',
        'waiting_confirmation': '#FFA500',
        'confirmed': '#007AFF',
        'accepted': '#5856D6',
        'otw': '#FF9500',
        'ongoing': '#5856D6',
        'completed': '#34C759',
        'cancelled': '#8E8E93',
        'expired': '#8E8E93',
        'refunded': '#FFA500',
    };
    return colorMap[status] || '#8E8E93';
};

export const formatDate = (dateString: string): string => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

export const formatDateOnly = (dateString: string): string => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });
};

export const formatTimeOnly = (dateString: string): string => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });
};

export const formatCurrency = (amount: number): string => {
    if (!amount && amount !== 0) return '-';
    return `Rp ${amount.toLocaleString('id-ID')}`;
};

export const formatNumber = (number: number): string => {
    if (!number && number !== 0) return '-';
    return number.toLocaleString('id-ID');
};

export const getRelativeTime = (dateString: string): string => {
    if (!dateString) return '-';

    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) {
        return `${diffInSeconds} detik yang lalu`;
    }

    const diffInMinutes = Math.floor(diffInSeconds / 60);
    if (diffInMinutes < 60) {
        return `${diffInMinutes} menit yang lalu`;
    }

    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) {
        return `${diffInHours} jam yang lalu`;
    }

    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) {
        return `${diffInDays} hari yang lalu`;
    }

    return formatDateOnly(dateString);
};

export const getPaymentMethodText = (method: string): string => {
    const methodMap: Record<string, string> = {
        'VA': 'Transfer Bank',
        'QR': 'QRIS',
        'CC': 'Kartu Kredit',
        'EWALLET': 'E-Wallet',
        'BANK_TRANSFER': 'Transfer Bank',
        'CREDIT_CARD': 'Kartu Kredit',
        'E_WALLET': 'E-Wallet',
    };
    return methodMap[method] || method;
};

export const getPaymentMethodIcon = (method: string): string => {
    const iconMap: Record<string, string> = {
        'VA': 'business-outline',
        'BANK_TRANSFER': 'business-outline',
        'QR': 'qr-code-outline',
        'CC': 'card-outline',
        'CREDIT_CARD': 'card-outline',
        'EWALLET': 'wallet-outline',
        'E_WALLET': 'wallet-outline',
    };
    return iconMap[method] || 'cash-outline';
};

export const getUserRoleText = (role: string): string => {
    const roleMap: Record<string, string> = {
        'user': 'Pengguna',
        'mitra': 'Mitra',
        'admin': 'Administrator',
    };
    return roleMap[role] || role;
};

export const hasRole = async (requiredRole: string): Promise<boolean> => {
    const userData = await getUserData();
    return userData?.role === requiredRole;
};

export const isAdmin = async (): Promise<boolean> => {
    return hasRole('admin');
};

export const isMitra = async (): Promise<boolean> => {
    return hasRole('mitra');
};

// Export api sebagai default
export default api;