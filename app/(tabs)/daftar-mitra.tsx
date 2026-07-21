import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    Linking,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';

// ========== KONFIGURASI API ==========
const API_BASE_URL = 'https://api.siappgo.id';
const API_VERSION = '/api/v1';

// ========== TYPE DEFINITIONS ==========
interface MitraRegistration {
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

// ========== API METHODS ==========
const api = {
    get: async (endpoint: string): Promise<any> => {
        return apiRequest(endpoint, { method: 'GET' });
    },
    put: async (endpoint: string, body?: any): Promise<any> => {
        return apiRequest(endpoint, { method: 'PUT', body });
    },
    delete: async (endpoint: string): Promise<any> => {
        return apiRequest(endpoint, { method: 'DELETE' });
    },
    post: async (endpoint: string, body?: any): Promise<any> => {
        return apiRequest(endpoint, { method: 'POST', body });
    },
    patch: async (endpoint: string, body?: any): Promise<any> => {
        return apiRequest(endpoint, { method: 'PATCH', body });
    },
};

// ========== MAIN COMPONENT ==========
export default function MitraApprovalScreen() {
    const [registrations, setRegistrations] = useState<MitraRegistration[]>([]);
    const [filteredRegistrations, setFilteredRegistrations] = useState<MitraRegistration[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedTab, setSelectedTab] = useState<'all' | 'pending' | 'verified'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMitra, setSelectedMitra] = useState<MitraRegistration | null>(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [imageErrors, setImageErrors] = useState<{ [key: string]: boolean }>({});

    const fetchRegistrations = async () => {
        try {
            setLoading(true);
            // Kirim status filter ke backend
            const statusParam = selectedTab === 'all' ? 'all' : selectedTab;
            const response = await api.get(`/mitra/admin/registrations?status=${statusParam}&search=${searchQuery}`);

            if (response.success) {
                setRegistrations(response.data);
                setFilteredRegistrations(response.data);
            } else {
                Alert.alert('Error', response.message);
            }
        } catch (error: any) {
            console.error('Error fetching registrations:', error);
            Alert.alert('Error', error.message || 'Gagal memuat data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchRegistrations();
    }, [selectedTab, searchQuery]);

    useEffect(() => {
        fetchRegistrations();
    }, [selectedTab]);

    useEffect(() => {
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const filtered = registrations.filter(reg =>
                reg.name.toLowerCase().includes(query) ||
                reg.email.toLowerCase().includes(query) ||
                reg.phone.includes(query) ||
                reg.specialization?.some(spec => spec.toLowerCase().includes(query))
            );
            setFilteredRegistrations(filtered);
        } else {
            setFilteredRegistrations(registrations);
        }
    }, [searchQuery, registrations]);

    const handleApprove = async (user_id: number, isVerified: boolean) => {
        const title = isVerified ? 'Konfirmasi Verifikasi' : 'Batalkan Verifikasi';
        const message = isVerified
            ? 'Apakah Anda yakin ingin memverifikasi mitra ini?'
            : 'Apakah Anda yakin ingin membatalkan verifikasi mitra ini?';

        const executeApprove = async () => {
            try {
                const response = await api.put(`/mitra/admin/approve/${user_id}`, {
                    is_verified: isVerified ? 1 : 0
                });

                if (response.success) {
                    if (Platform.OS === 'web') {
                        window.alert(response.message || 'Sukses');
                    } else {
                        Alert.alert('Sukses', response.message);
                    }

                    fetchRegistrations();
                    if (selectedMitra && selectedMitra.user_id === user_id) {
                        setModalVisible(false);
                    }
                } else {
                    if (Platform.OS === 'web') {
                        window.alert(response.message || 'Error');
                    } else {
                        Alert.alert('Error', response.message);
                    }
                }
            } catch (error: any) {
                const errMsg = error.message || 'Terjadi kesalahan';
                if (Platform.OS === 'web') {
                    window.alert(errMsg);
                } else {
                    Alert.alert('Error', errMsg);
                }
            }
        };

        if (Platform.OS === 'web') {
            const confirmWeb = window.confirm(`${title}\n\n${message}`);
            if (confirmWeb) {
                await executeApprove();
            }
        } else {
            Alert.alert(title, message, [
                { text: 'Batal', style: 'cancel' },
                { text: 'Ya', onPress: executeApprove }
            ]);
        }
    };

    const handleDelete = async (user_id: number) => {
        const title = 'Hapus Mitra';
        const message = 'Apakah Anda yakin ingin menghapus mitra ini? Tindakan ini tidak dapat dibatalkan.';

        const executeDelete = async () => {
            try {
                const response = await api.delete(`/mitra/admin/delete/${user_id}`);

                if (response.success) {
                    if (Platform.OS === 'web') {
                        window.alert(response.message || 'Sukses');
                    } else {
                        Alert.alert('Sukses', response.message);
                    }

                    fetchRegistrations();
                    if (selectedMitra && selectedMitra.user_id === user_id) {
                        setModalVisible(false);
                    }
                } else {
                    if (Platform.OS === 'web') {
                        window.alert(response.message || 'Error');
                    } else {
                        Alert.alert('Error', response.message);
                    }
                }
            } catch (error: any) {
                const errMsg = error.message || 'Terjadi kesalahan';
                if (Platform.OS === 'web') {
                    window.alert(errMsg);
                } else {
                    Alert.alert('Error', errMsg);
                }
            }
        };

        if (Platform.OS === 'web') {
            const confirmWeb = window.confirm(`${title}\n\n${message}`);
            if (confirmWeb) {
                await executeDelete();
            }
        } else {
            Alert.alert(title, message, [
                { text: 'Batal', style: 'cancel' },
                { text: 'Hapus', style: 'destructive', onPress: executeDelete }
            ]);
        }
    };

    const viewMitraDetail = async (user_id: number) => {
        setDetailLoading(true);
        setModalVisible(true);

        try {
            const response = await api.get(`/mitra/admin/registrations/${user_id}`);
            if (response.success) {
                setSelectedMitra(response.data);
            } else {
                Alert.alert('Error', response.message);
                setModalVisible(false);
            }
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Gagal memuat detail');
            setModalVisible(false);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleImageError = (imageKey: string) => {
        setImageErrors(prev => ({ ...prev, [imageKey]: true }));
    };

    const renderProfileImage = (item: MitraRegistration, size: 'small' | 'large' = 'small') => {
        const imageKey = `profile_${item.user_id}_${size}`;
        const isError = imageErrors[imageKey];

        if (item.profile_pic && !isError) {
            return (
                <Image
                    source={{ uri: item.profile_pic }}
                    style={size === 'small' ? styles.avatar : styles.modalAvatar}
                    onError={() => handleImageError(imageKey)}
                />
            );
        }

        // Placeholder jika tidak ada gambar atau error
        return (
            <View style={size === 'small' ? styles.avatarPlaceholder : styles.modalAvatarPlaceholder}>
                <Text style={size === 'small' ? styles.avatarText : styles.modalAvatarText}>
                    {item.name.charAt(0).toUpperCase()}
                </Text>
            </View>
        );
    };

    const renderCertificate = (certificateUrl: string | null, userId: number) => {
        if (!certificateUrl) return null;

        const isImage = certificateUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i);
        const certKey = `certificate_${userId}`;
        const isError = imageErrors[certKey];

        return (
            <View style={styles.certificateContainer}>
                <Text style={styles.detailLabel}>Sertifikat</Text>
                <TouchableOpacity
                    style={styles.certificateLink}
                    onPress={() => Linking.openURL(certificateUrl)}
                >
                    <Ionicons name="document-text-outline" size={20} color="#007AFF" />
                    <Text style={styles.certificateLinkText}>Lihat Sertifikat</Text>
                </TouchableOpacity>

                {isImage && !isError && (
                    <View style={styles.certificatePreview}>
                        <Image
                            source={{ uri: certificateUrl }}
                            style={styles.certificateImage}
                            resizeMode="contain"
                            onError={() => handleImageError(certKey)}
                        />
                    </View>
                )}
            </View>
        );
    };

    const renderRegistrationCard = ({ item }: { item: MitraRegistration }) => (
        <TouchableOpacity
            style={styles.card}
            onPress={() => viewMitraDetail(item.user_id)}
            activeOpacity={0.7}
        >
            <View style={styles.cardHeader}>
                <View style={styles.avatarContainer}>
                    {renderProfileImage(item, 'small')}
                </View>
                <View style={styles.cardInfo}>
                    <Text style={styles.mitraName}>{item.name}</Text>
                    <Text style={styles.mitraEmail}>{item.email}</Text>
                    <Text style={styles.mitraPhone}>{item.phone}</Text>
                </View>
                <View style={[
                    styles.statusBadge,
                    item.is_verified === 1 ? styles.verifiedBadge : styles.pendingBadge
                ]}>
                    <Text style={styles.statusText}>
                        {item.is_verified === 1 ? '✓ Terverifikasi' : '⏳ Menunggu'}
                    </Text>
                </View>
            </View>

            <View style={styles.cardBody}>
                <View style={styles.specializationContainer}>
                    <Ionicons name="medical-outline" size={16} color="#666" />
                    <Text style={styles.specializationText}>
                        {item.specialization?.slice(0, 2).join(', ')}
                        {item.specialization?.length > 2 && ` +${item.specialization.length - 2}`}
                    </Text>
                </View>
                <View style={styles.locationContainer}>
                    <Ionicons name="location-outline" size={16} color="#666" />
                    <Text style={styles.locationText} numberOfLines={1}>
                        {item.address}
                    </Text>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <Text style={styles.registerDate}>
                    📅 {new Date(item.mitra_registered_at).toLocaleDateString('id-ID')}
                </Text>
                <View style={styles.actionButtons}>
                    {item.is_verified === 0 && (
                        <TouchableOpacity
                            style={[styles.actionButton, styles.approveButton]}
                            onPress={() => handleApprove(item.user_id, true)}
                        >
                            <Ionicons name="checkmark" size={18} color="#FFF" />
                            <Text style={styles.actionButtonText}>Verifikasi</Text>
                        </TouchableOpacity>
                    )}
                    {item.is_verified === 1 && (
                        <TouchableOpacity
                            style={[styles.actionButton, styles.rejectButton]}
                            onPress={() => handleApprove(item.user_id, false)}
                        >
                            <Ionicons name="close" size={18} color="#FFF" />
                            <Text style={styles.actionButtonText}>Batalkan</Text>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity
                        style={[styles.actionButton, styles.deleteButton]}
                        onPress={() => handleDelete(item.user_id)}
                    >
                        <Ionicons name="trash-outline" size={18} color="#FFF" />
                        <Text style={styles.actionButtonText}>Hapus</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </TouchableOpacity>
    );

    const DetailModal = () => (
        <Modal
            animationType="slide"
            transparent={true}
            visible={modalVisible}
            onRequestClose={() => setModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Detail Mitra</Text>
                        <TouchableOpacity onPress={() => setModalVisible(false)}>
                            <Ionicons name="close" size={24} color="#333" />
                        </TouchableOpacity>
                    </View>

                    {detailLoading ? (
                        <View style={styles.modalLoading}>
                            <ActivityIndicator size="large" color="#007AFF" />
                            <Text>Memuat detail...</Text>
                        </View>
                    ) : selectedMitra && (
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <View style={styles.modalProfileSection}>
                                <View style={styles.modalAvatarContainer}>
                                    {renderProfileImage(selectedMitra, 'large')}
                                </View>
                                <Text style={styles.modalName}>{selectedMitra.name}</Text>
                                <View style={[
                                    styles.modalStatusBadge,
                                    selectedMitra.is_verified === 1 ? styles.verifiedBadge : styles.pendingBadge
                                ]}>
                                    <Text style={styles.statusText}>
                                        {selectedMitra.is_verified === 1 ? '✓ Terverifikasi' : '⏳ Menunggu Verifikasi'}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.detailSection}>
                                <Text style={styles.sectionTitle}>
                                    <Ionicons name="person-outline" size={18} /> Informasi Pribadi
                                </Text>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Email</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.email}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Telepon</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.phone}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Tanggal Daftar</Text>
                                    <Text style={styles.detailValue}>
                                        {new Date(selectedMitra.mitra_registered_at).toLocaleDateString('id-ID', {
                                            day: 'numeric',
                                            month: 'long',
                                            year: 'numeric'
                                        })}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.detailSection}>
                                <Text style={styles.sectionTitle}>
                                    <Ionicons name="briefcase-outline" size={18} /> Informasi Profesional
                                </Text>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Spesialisasi</Text>
                                    <View style={styles.specializationList}>
                                        {selectedMitra.specialization?.map((spec, idx) => (
                                            <View key={idx} style={styles.specializationTag}>
                                                <Text style={styles.specializationTagText}>{spec}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                {renderCertificate(selectedMitra.certificate_url, selectedMitra.user_id)}

                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Alamat</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.address}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Radius Layanan</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.service_radius_km} km</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Jam Kerja</Text>
                                    <Text style={styles.detailValue}>
                                        {selectedMitra.working_start.substring(0, 5)} - {selectedMitra.working_end.substring(0, 5)}
                                    </Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Hari Kerja</Text>
                                    <View style={styles.workingDaysList}>
                                        {selectedMitra.working_days?.map((day, idx) => (
                                            <Text key={idx} style={styles.workingDayTag}>{day}</Text>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            <View style={styles.detailSection}>
                                <Text style={styles.sectionTitle}>
                                    <Ionicons name="business-outline" size={18} /> Informasi Bank
                                </Text>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Nama Bank</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.bank_name || '-'}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Nomor Rekening</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.bank_account_number || '-'}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Nama Pemilik</Text>
                                    <Text style={styles.detailValue}>{selectedMitra.bank_account_name || '-'}</Text>
                                </View>
                            </View>

                            <View style={styles.detailSection}>
                                <Text style={styles.sectionTitle}>
                                    <Ionicons name="stats-chart-outline" size={18} /> Statistik
                                </Text>
                                <View style={styles.statsContainer}>
                                    <View style={styles.statItem}>
                                        <Text style={styles.statValue}>{selectedMitra.total_orders || 0}</Text>
                                        <Text style={styles.statLabel}>Total Pesanan</Text>
                                    </View>
                                    <View style={styles.statDivider} />
                                    <View style={styles.statItem}>
                                        <Text style={styles.statValue}>{selectedMitra.avg_rating?.toFixed(1) || '0'}</Text>
                                        <Text style={styles.statLabel}>Rating ⭐</Text>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.modalActions}>
                                {selectedMitra.is_verified === 0 && (
                                    <TouchableOpacity
                                        style={[styles.modalActionButton, styles.approveButton]}
                                        onPress={() => handleApprove(selectedMitra.user_id, true)}
                                    >
                                        <Ionicons name="checkmark-circle" size={20} color="#FFF" />
                                        <Text style={styles.modalActionButtonText}>Verifikasi Mitra</Text>
                                    </TouchableOpacity>
                                )}
                                {selectedMitra.is_verified === 1 && (
                                    <TouchableOpacity
                                        style={[styles.modalActionButton, styles.rejectButton]}
                                        onPress={() => handleApprove(selectedMitra.user_id, false)}
                                    >
                                        <Ionicons name="close-circle" size={20} color="#FFF" />
                                        <Text style={styles.modalActionButtonText}>Batalkan Verifikasi</Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    style={[styles.modalActionButton, styles.deleteButton]}
                                    onPress={() => handleDelete(selectedMitra.user_id)}
                                >
                                    <Ionicons name="trash" size={20} color="#FFF" />
                                    <Text style={styles.modalActionButtonText}>Hapus Mitra</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );

    // Hitung statistik untuk ditampilkan di tab
    const stats = {
        all: registrations.length,
        pending: registrations.filter(r => r.is_verified === 0).length,
        verified: registrations.filter(r => r.is_verified === 1).length
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Manajemen Mitra</Text>
                <Text style={styles.headerSubtitle}>
                    Kelola pendaftaran dan verifikasi mitra
                </Text>
            </View>

            <View style={styles.searchContainer}>
                <Ionicons name="search-outline" size={20} color="#999" />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Cari mitra berdasarkan nama, email, telepon..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholderTextColor="#999"
                />
                {searchQuery !== '' && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={20} color="#999" />
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.tabsContainer}>
                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'all' && styles.activeTab]}
                    onPress={() => setSelectedTab('all')}
                >
                    <Text style={[styles.tabText, selectedTab === 'all' && styles.activeTabText]}>
                        Semua
                    </Text>
                    <View style={[styles.tabBadge, selectedTab === 'all' && styles.activeTabBadge]}>
                        <Text style={[styles.tabBadgeText, selectedTab === 'all' && styles.activeTabBadgeText]}>
                            {stats.all}
                        </Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'pending' && styles.activeTab]}
                    onPress={() => setSelectedTab('pending')}
                >
                    <Text style={[styles.tabText, selectedTab === 'pending' && styles.activeTabText]}>
                        Menunggu
                    </Text>
                    <View style={[styles.tabBadge, styles.pendingBadge, selectedTab === 'pending' && styles.activeTabBadge]}>
                        <Text style={styles.tabBadgeText}>
                            {stats.pending}
                        </Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, selectedTab === 'verified' && styles.activeTab]}
                    onPress={() => setSelectedTab('verified')}
                >
                    <Text style={[styles.tabText, selectedTab === 'verified' && styles.activeTabText]}>
                        Terverifikasi
                    </Text>
                    <View style={[styles.tabBadge, styles.verifiedBadge, selectedTab === 'verified' && styles.activeTabBadge]}>
                        <Text style={styles.tabBadgeText}>
                            {stats.verified}
                        </Text>
                    </View>
                </TouchableOpacity>
            </View>

            {loading && !refreshing ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#007AFF" />
                    <Text style={styles.loadingText}>Memuat data mitra...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredRegistrations}
                    keyExtractor={(item) => item.user_id.toString()}
                    renderItem={renderRegistrationCard}
                    contentContainerStyle={styles.listContent}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="people-outline" size={64} color="#ccc" />
                            <Text style={styles.emptyTitle}>Tidak Ada Data</Text>
                            <Text style={styles.emptyText}>
                                {searchQuery ?
                                    'Tidak ditemukan mitra yang sesuai dengan pencarian' :
                                    selectedTab === 'pending'
                                        ? 'Tidak ada mitra yang menunggu verifikasi'
                                        : selectedTab === 'verified'
                                            ? 'Belum ada mitra yang terverifikasi'
                                            : 'Belum ada mitra terdaftar'
                                }
                            </Text>
                        </View>
                    }
                />
            )}

            <DetailModal />
        </View>
    );
}

// ========== STYLES ==========
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F2F2F7',
    },
    header: {
        backgroundColor: '#FFF',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E5EA',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#000',
    },
    headerSubtitle: {
        fontSize: 14,
        color: '#666',
        marginTop: 4,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        margin: 16,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    searchInput: {
        flex: 1,
        paddingVertical: 12,
        fontSize: 16,
        color: '#000',
        marginLeft: 8,
    },
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: '#FFF',
        marginHorizontal: 16,
        marginBottom: 16,
        borderRadius: 12,
        padding: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 8,
        gap: 8,
    },
    activeTab: {
        backgroundColor: '#007AFF',
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#666',
    },
    activeTabText: {
        color: '#FFF',
    },
    tabBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        minWidth: 24,
        alignItems: 'center',
        backgroundColor: '#E5E5EA',
    },
    activeTabBadge: {
        backgroundColor: 'rgba(255,255,255,0.2)',
    },
    tabBadgeText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#666',
    },
    activeTabBadgeText: {
        color: '#FFF',
    },
    listContent: {
        paddingBottom: 20,
    },
    card: {
        backgroundColor: '#FFF',
        marginHorizontal: 16,
        marginBottom: 12,
        borderRadius: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        padding: 16,
        alignItems: 'center',
    },
    avatarContainer: {
        marginRight: 12,
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    avatarPlaceholder: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#007AFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFF',
    },
    cardInfo: {
        flex: 1,
    },
    mitraName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000',
    },
    mitraEmail: {
        fontSize: 12,
        color: '#666',
        marginTop: 2,
    },
    mitraPhone: {
        fontSize: 12,
        color: '#999',
        marginTop: 2,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    verifiedBadge: {
        backgroundColor: '#34C759',
    },
    pendingBadge: {
        backgroundColor: '#FFA500',
    },
    statusText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '600',
    },
    cardBody: {
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 8,
    },
    specializationContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    specializationText: {
        fontSize: 13,
        color: '#666',
        flex: 1,
    },
    locationContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    locationText: {
        fontSize: 13,
        color: '#666',
        flex: 1,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
        backgroundColor: '#F8F9FA',
        borderTopWidth: 1,
        borderTopColor: '#F2F2F7',
    },
    registerDate: {
        fontSize: 11,
        color: '#999',
    },
    actionButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        gap: 4,
    },
    approveButton: {
        backgroundColor: '#34C759',
    },
    rejectButton: {
        backgroundColor: '#FFA500',
    },
    deleteButton: {
        backgroundColor: '#FF3B30',
    },
    actionButtonText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '600',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
        color: '#666',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
        marginHorizontal: 40,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#333',
        marginTop: 16,
    },
    emptyText: {
        fontSize: 14,
        color: '#999',
        textAlign: 'center',
        marginTop: 8,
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
    modalProfileSection: {
        alignItems: 'center',
        paddingVertical: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#F2F2F7',
    },
    modalAvatarContainer: {
        marginBottom: 12,
    },
    modalAvatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
    },
    modalAvatarPlaceholder: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#007AFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalAvatarText: {
        fontSize: 40,
        fontWeight: 'bold',
        color: '#FFF',
    },
    modalName: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#000',
        marginBottom: 8,
    },
    modalStatusBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
    },
    detailSection: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F2F2F7',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#007AFF',
        marginBottom: 12,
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
        fontWeight: '500',
    },
    specializationList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    specializationTag: {
        backgroundColor: '#E8F0FE',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    specializationTagText: {
        fontSize: 12,
        color: '#007AFF',
    },
    certificateContainer: {
        marginBottom: 12,
    },
    certificateLink: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginVertical: 8,
        padding: 8,
        backgroundColor: '#F8F9FA',
        borderRadius: 8,
    },
    certificateLinkText: {
        fontSize: 14,
        color: '#007AFF',
        textDecorationLine: 'underline',
    },
    certificatePreview: {
        marginTop: 8,
        borderRadius: 8,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    certificateImage: {
        width: '100%',
        height: 200,
        backgroundColor: '#F8F9FA',
    },
    workingDaysList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    workingDayTag: {
        backgroundColor: '#F2F2F7',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        fontSize: 12,
        color: '#666',
    },
    statsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        paddingVertical: 12,
    },
    statItem: {
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#007AFF',
    },
    statLabel: {
        fontSize: 12,
        color: '#666',
        marginTop: 4,
    },
    statDivider: {
        width: 1,
        backgroundColor: '#E5E5EA',
    },
    modalActions: {
        padding: 20,
        gap: 12,
        marginBottom: 20,
    },
    modalActionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
        borderRadius: 12,
        gap: 8,
    },
    modalActionButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
});