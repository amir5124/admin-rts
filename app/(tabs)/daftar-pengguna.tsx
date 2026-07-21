import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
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

interface User {
    id: number;
    name: string;
    phone: string;
    email: string;
    role: string;
    is_active: boolean;
    created_at: string;
    total_orders?: number;
    profile_pic?: string | null;
}

interface UserStats {
    total_users: number;
    total_customers: number;
    total_mitras: number;
    total_admins: number;
    active_users: number;
    inactive_users: number;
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
const getAllUsers = async (): Promise<any> => {
    return apiRequest('/users', { method: 'GET' });
};

const updateUserStatus = async (userId: number, isActive: boolean): Promise<any> => {
    return apiRequest(`/users/${userId}/status`, {
        method: 'PUT',
        body: { is_active: isActive }
    });
};

const getUserStatistics = async (): Promise<any> => {
    return apiRequest('/users/statistics', { method: 'GET' });
};

// ========== HELPER FUNCTIONS ==========
const formatDate = (dateString: string): string => {
    if (!dateString) return '-';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '-';
        return date.toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
        });
    } catch (error) {
        return '-';
    }
};

const getRoleText = (role: string): string => {
    switch (role) {
        case 'mitra': return 'Mitra';
        case 'admin': return 'Admin';
        default: return 'Customer';
    }
};

export default function DaftarPenggunaScreen() {
    const [users, setUsers] = useState<User[]>([]);
    const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
    const [stats, setStats] = useState<UserStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRole, setSelectedRole] = useState<string>('all');
    const [selectedStatus, setSelectedStatus] = useState<string>('all');
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [updating, setUpdating] = useState(false);

    const fetchUsers = async () => {
        try {
            setLoading(true);

            const usersResponse = await getAllUsers();
            if (usersResponse.success && usersResponse.data) {
                setUsers(usersResponse.data.users);
                setFilteredUsers(usersResponse.data.users);
            }

            const statsResponse = await getUserStatistics();
            if (statsResponse.success && statsResponse.data) {
                setStats(statsResponse.data);
            }

        } catch (error: any) {
            console.error('Error fetching users:', error);
            Alert.alert('Error', error.message || 'Gagal memuat data pengguna');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchUsers();
    }, []);

    useEffect(() => {
        fetchUsers();
    }, []);

    useEffect(() => {
        let filtered = [...users];

        if (selectedRole !== 'all') {
            filtered = filtered.filter(user => user.role === selectedRole);
        }

        if (selectedStatus !== 'all') {
            filtered = filtered.filter(user =>
                selectedStatus === 'active' ? user.is_active : !user.is_active
            );
        }

        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(user =>
                user.name.toLowerCase().includes(query) ||
                user.email.toLowerCase().includes(query) ||
                user.phone.includes(query)
            );
        }

        setFilteredUsers(filtered);
    }, [searchQuery, selectedRole, selectedStatus, users]);

    const handleUserPress = (user: User) => {
        setSelectedUser(user);
        setModalVisible(true);
    };

    const toggleUserStatus = async (userId: number, currentStatus: boolean) => {
        Alert.alert(
            'Konfirmasi',
            `Apakah Anda yakin ingin ${currentStatus ? 'menonaktifkan' : 'mengaktifkan'} pengguna ini?`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Ya',
                    onPress: async () => {
                        setUpdating(true);
                        try {
                            const response = await updateUserStatus(userId, !currentStatus);
                            if (response.success) {
                                setUsers(prevUsers =>
                                    prevUsers.map(user =>
                                        user.id === userId
                                            ? { ...user, is_active: !currentStatus }
                                            : user
                                    )
                                );
                                Alert.alert('Sukses', response.message);
                                setModalVisible(false);
                                const statsResponse = await getUserStatistics();
                                if (statsResponse.success && statsResponse.data) {
                                    setStats(statsResponse.data);
                                }
                            } else {
                                Alert.alert('Error', response.message);
                            }
                        } catch (error: any) {
                            Alert.alert('Error', error.message || 'Gagal mengubah status pengguna');
                        } finally {
                            setUpdating(false);
                        }
                    }
                }
            ]
        );
    };

    const StatCard = ({ title, value, color, icon }: { title: string; value: number; color: string; icon: string }) => (
        <View style={[styles.statCard, { borderLeftColor: color }]}>
            <View style={styles.statCardLeft}>
                <Ionicons name={icon as any} size={24} color={color} />
            </View>
            <View style={styles.statCardRight}>
                <Text style={[styles.statValue, { color: color }]}>{value}</Text>
                <Text style={styles.statTitle}>{title}</Text>
            </View>
        </View>
    );

    const renderUserCard = ({ item }: { item: User }) => (
        <TouchableOpacity style={styles.userCard} onPress={() => handleUserPress(item)} activeOpacity={0.7}>
            <View style={styles.cardHeader}>
                <View style={[styles.avatarContainer, !item.is_active && styles.avatarInactive]}>
                    <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.userInfo}>
                    <Text style={[styles.userName, !item.is_active && styles.textInactive]}>{item.name}</Text>
                    <Text style={styles.userRole}>{getRoleText(item.role)}</Text>
                </View>
                <View style={[styles.statusBadge, item.is_active ? styles.activeBadge : styles.inactiveBadge]}>
                    <Text style={styles.statusText}>{item.is_active ? 'Aktif' : 'Nonaktif'}</Text>
                </View>
            </View>
            <View style={[styles.cardFooter, !item.is_active && styles.cardFooterInactive]}>
                <View style={styles.footerItem}>
                    <Ionicons name="call-outline" size={14} color={!item.is_active ? "#999" : "#666"} />
                    <Text style={[styles.footerText, !item.is_active && styles.textInactive]}>{item.phone}</Text>
                </View>
                <View style={styles.footerItem}>
                    <Ionicons name="mail-outline" size={14} color={!item.is_active ? "#999" : "#666"} />
                    <Text style={[styles.footerText, !item.is_active && styles.textInactive]} numberOfLines={1}>{item.email}</Text>
                </View>
            </View>
        </TouchableOpacity>
    );

    const UserDetailModal = () => (
        <Modal
            animationType="slide"
            transparent={true}
            visible={modalVisible}
            onRequestClose={() => setModalVisible(false)}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Detail Pengguna</Text>
                        <TouchableOpacity onPress={() => setModalVisible(false)}>
                            <Ionicons name="close" size={24} color="#333" />
                        </TouchableOpacity>
                    </View>

                    {selectedUser && (
                        <FlatList
                            data={[{ key: 'detail' }]}
                            renderItem={() => (
                                <View>
                                    <View style={styles.modalAvatarContainer}>
                                        <View style={[styles.modalAvatar, !selectedUser.is_active && styles.modalAvatarInactive]}>
                                            <Text style={styles.modalAvatarText}>
                                                {selectedUser.name.charAt(0).toUpperCase()}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.detailSection}>
                                        <Text style={styles.sectionTitle}>Informasi Pribadi</Text>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>Nama Lengkap</Text>
                                            <Text style={[styles.detailValue, !selectedUser.is_active && styles.textInactive]}>{selectedUser.name}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>No. Telepon</Text>
                                            <Text style={styles.detailValue}>{selectedUser.phone}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>Email</Text>
                                            <Text style={styles.detailValue}>{selectedUser.email}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>Role</Text>
                                            <Text style={styles.detailValue}>{getRoleText(selectedUser.role)}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>Status</Text>
                                            <View style={[styles.statusBadgeSmall, selectedUser.is_active ? styles.activeBadgeSmall : styles.inactiveBadgeSmall]}>
                                                <Text style={styles.statusTextSmall}>
                                                    {selectedUser.is_active ? 'Aktif' : 'Nonaktif'}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>Bergabung</Text>
                                            <Text style={styles.detailValue}>{formatDate(selectedUser.created_at)}</Text>
                                        </View>
                                        {selectedUser.total_orders !== undefined && (
                                            <View style={styles.detailRow}>
                                                <Text style={styles.detailLabel}>Total Pesanan</Text>
                                                <Text style={styles.detailValue}>{selectedUser.total_orders}</Text>
                                            </View>
                                        )}
                                    </View>

                                    <TouchableOpacity
                                        style={[
                                            styles.actionButton,
                                            selectedUser.is_active ? styles.deactivateButton : styles.activateButton
                                        ]}
                                        onPress={() => toggleUserStatus(selectedUser.id, selectedUser.is_active)}
                                        disabled={updating}
                                    >
                                        {updating ? (
                                            <ActivityIndicator size="small" color="#FFF" />
                                        ) : (
                                            <Text style={styles.actionButtonText}>
                                                {selectedUser.is_active ? 'Nonaktifkan Pengguna' : 'Aktifkan Pengguna'}
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            )}
                            keyExtractor={() => 'detail'}
                            showsVerticalScrollIndicator={false}
                        />
                    )}
                </View>
            </View>
        </Modal>
    );

    const FilterSection = () => (
        <View style={styles.filterWrapper}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                contentContainerStyle={styles.filterScrollContent}
            >
                {/* Role Filters */}
                <View style={styles.filterGroup}>
                    <Ionicons name="people-outline" size={16} color="#666" />
                    <Text style={styles.filterLabel}>Role</Text>
                    <View style={styles.filterChips}>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedRole === 'all' && styles.filterChipActive]}
                            onPress={() => setSelectedRole('all')}
                        >
                            <Text style={[styles.filterText, selectedRole === 'all' && styles.filterTextActive]}>Semua</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedRole === 'customer' && styles.filterChipActive]}
                            onPress={() => setSelectedRole('customer')}
                        >
                            <Text style={[styles.filterText, selectedRole === 'customer' && styles.filterTextActive]}>Customer</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedRole === 'mitra' && styles.filterChipActive]}
                            onPress={() => setSelectedRole('mitra')}
                        >
                            <Text style={[styles.filterText, selectedRole === 'mitra' && styles.filterTextActive]}>Mitra</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedRole === 'admin' && styles.filterChipActive]}
                            onPress={() => setSelectedRole('admin')}
                        >
                            <Text style={[styles.filterText, selectedRole === 'admin' && styles.filterTextActive]}>Admin</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.filterDivider} />

                {/* Status Filters */}
                <View style={styles.filterGroup}>
                    <Ionicons name="checkmark-circle-outline" size={16} color="#666" />
                    <Text style={styles.filterLabel}>Status</Text>
                    <View style={styles.filterChips}>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedStatus === 'all' && styles.filterChipActive]}
                            onPress={() => setSelectedStatus('all')}
                        >
                            <Text style={[styles.filterText, selectedStatus === 'all' && styles.filterTextActive]}>Semua</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedStatus === 'active' && styles.filterChipActive]}
                            onPress={() => setSelectedStatus('active')}
                        >
                            <Text style={[styles.filterText, selectedStatus === 'active' && styles.filterTextActive]}>Aktif</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterChip, selectedStatus === 'inactive' && styles.filterChipActive]}
                            onPress={() => setSelectedStatus('inactive')}
                        >
                            <Text style={[styles.filterText, selectedStatus === 'inactive' && styles.filterTextActive]}>Nonaktif</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </View>
    );

    if (loading && !refreshing) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#FF0000" />
                <Text style={styles.loadingText}>Memuat data pengguna...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Manajemen Pengguna</Text>
                <Text style={styles.headerSubtitle}>Kelola data pengguna aplikasi</Text>
            </View>

            {/* Stat Cards - Grid 2 Columns */}
            {stats && (
                <View style={styles.statsGrid}>
                    <StatCard title="Total Pengguna" value={stats.total_users} color="#FF0000" icon="people-outline" />
                    <StatCard title="Customer" value={stats.total_customers} color="#007AFF" icon="person-outline" />
                    <StatCard title="Mitra" value={stats.total_mitras} color="#34C759" icon="medkit-outline" />
                    <StatCard title="Admin" value={stats.total_admins} color="#5856D6" icon="shield-outline" />
                    <StatCard title="Aktif" value={stats.active_users} color="#34C759" icon="checkmark-circle-outline" />
                    <StatCard title="Nonaktif" value={stats.inactive_users} color="#8E8E93" icon="close-circle-outline" />
                </View>
            )}

            <View style={styles.searchContainer}>
                <Ionicons name="search-outline" size={20} color="#999" />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Cari pengguna berdasarkan nama, email, atau telepon..."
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

            <FilterSection />

            <FlatList
                data={filteredUsers}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderUserCard}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF0000']} />
                }
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="people-outline" size={64} color="#ccc" />
                        <Text style={styles.emptyTitle}>Tidak Ada Pengguna</Text>
                        <Text style={styles.emptyText}>
                            {searchQuery ? 'Tidak ada pengguna yang sesuai dengan pencarian' : 'Belum ada pengguna terdaftar'}
                        </Text>
                    </View>
                }
            />

            <UserDetailModal />
        </View>
    );
}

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
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#FFF',
        padding: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E5EA',
    },
    statCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8F9FA',
        borderRadius: 12,
        padding: 12,
        margin: 4,
        width: '47%',
        borderLeftWidth: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    statCardLeft: {
        marginRight: 10,
    },
    statCardRight: {
        flex: 1,
    },
    statValue: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    statTitle: {
        fontSize: 11,
        color: '#666',
        marginTop: 2,
    },
    filterWrapper: {
        backgroundColor: '#FFF',
        marginHorizontal: 16,
        marginVertical: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E5E5EA',
        overflow: 'hidden',
    },
    filterScroll: {
        flexGrow: 0,
    },
    filterScrollContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 16,
    },
    filterGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    filterLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#333',
        marginRight: 2,
    },
    filterChips: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    filterChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: '#F8F9FA',
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    filterChipActive: {
        backgroundColor: '#FF0000',
        borderColor: '#FF0000',
    },
    filterText: {
        fontSize: 12,
        color: '#666',
        fontWeight: '500',
    },
    filterTextActive: {
        color: '#FFF',
        fontWeight: '600',
    },
    filterDivider: {
        width: 1,
        height: 30,
        backgroundColor: '#E5E5EA',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFF',
        margin: 16,
        marginBottom: 8,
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
    listContent: {
        paddingBottom: 20,
    },
    userCard: {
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
        alignItems: 'center',
        padding: 16,
    },
    avatarContainer: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#FF0000',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    avatarInactive: {
        backgroundColor: '#8E8E93',
        opacity: 0.7,
    },
    avatarText: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFF',
    },
    userInfo: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000',
    },
    userRole: {
        fontSize: 12,
        color: '#666',
        marginTop: 2,
    },
    textInactive: {
        color: '#999',
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    activeBadge: {
        backgroundColor: '#34C759',
    },
    inactiveBadge: {
        backgroundColor: '#8E8E93',
    },
    statusText: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '600',
    },
    cardFooter: {
        flexDirection: 'row',
        padding: 12,
        backgroundColor: '#F8F9FA',
        borderTopWidth: 1,
        borderTopColor: '#F2F2F7',
        gap: 16,
        flexWrap: 'wrap',
    },
    cardFooterInactive: {
        backgroundColor: '#FAFAFA',
        opacity: 0.8,
    },
    footerItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        flex: 1,
    },
    footerText: {
        fontSize: 12,
        color: '#666',
        flex: 1,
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
    modalAvatarContainer: {
        alignItems: 'center',
        paddingVertical: 20,
    },
    modalAvatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FF0000',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalAvatarInactive: {
        backgroundColor: '#8E8E93',
        opacity: 0.7,
    },
    modalAvatarText: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#FFF',
    },
    detailSection: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F2F2F7',
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FF0000',
        marginBottom: 12,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    detailLabel: {
        fontSize: 14,
        color: '#666',
        flex: 1,
    },
    detailValue: {
        fontSize: 14,
        color: '#333',
        fontWeight: '500',
        flex: 2,
    },
    statusBadgeSmall: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    activeBadgeSmall: {
        backgroundColor: '#34C759',
    },
    inactiveBadgeSmall: {
        backgroundColor: '#8E8E93',
    },
    statusTextSmall: {
        color: '#FFF',
        fontSize: 11,
        fontWeight: '600',
    },
    actionButton: {
        margin: 16,
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    activateButton: {
        backgroundColor: '#34C759',
    },
    deactivateButton: {
        backgroundColor: '#FF3B30',
    },
    actionButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
});