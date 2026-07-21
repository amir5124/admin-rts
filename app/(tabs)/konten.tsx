// app/(tabs)/manajemen-layanan.tsx
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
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

// ========== TYPE DEFINITIONS ==========
interface Price {
    duration: number;
    price: number;
}

interface Service {
    id: number;
    service_name: string;
    description: string;
    service_image: string | null;
    created_at: string;
    prices: Price[];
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
const getAllServices = async (): Promise<any> => {
    return apiRequest('/services', { method: 'GET' });
};

const getServiceById = async (id: number): Promise<any> => {
    return apiRequest(`/services/${id}`, { method: 'GET' });
};

const createService = async (data: {
    service_name: string;
    description: string;
    service_image?: string;
    prices: Price[];
}): Promise<any> => {
    return apiRequest('/services', {
        method: 'POST',
        body: data
    });
};

const updateService = async (id: number, data: {
    service_name: string;
    description: string;
    service_image?: string;
    prices: Price[];
}): Promise<any> => {
    return apiRequest(`/services/${id}`, {
        method: 'PUT',
        body: data
    });
};

const deleteService = async (id: number): Promise<any> => {
    return apiRequest(`/services/${id}`, { method: 'DELETE' });
};

// ========== HELPER FUNCTIONS ==========
const formatCurrency = (amount: number): string => {
    if (!amount) return 'Rp 0';
    return `Rp ${amount.toLocaleString('id-ID')}`;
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
        });
    } catch (error) {
        return '-';
    }
};

// ========== MAIN COMPONENT ==========
export default function ManajemenLayananScreen() {
    const [services, setServices] = useState<Service[]>([]);
    const [filteredServices, setFilteredServices] = useState<Service[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [modalVisible, setModalVisible] = useState(false);
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
    const [selectedService, setSelectedService] = useState<Service | null>(null);
    const [formData, setFormData] = useState({
        service_name: '',
        description: '',
        service_image: '',
        prices: [{ duration: 60, price: 0 }] as Price[]
    });
    const [submitting, setSubmitting] = useState(false);

    // Ref untuk mencegah multiple submit
    const isSubmittingRef = useRef(false);

    const fetchServices = async () => {
        try {
            setLoading(true);
            const response = await getAllServices();
            if (response.success && response.data) {
                setServices(response.data);
                setFilteredServices(response.data);
            }
        } catch (error: any) {
            console.error('Error fetching services:', error);
            Alert.alert('Error', error.message || 'Gagal memuat data layanan');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchServices();
    }, []);

    useEffect(() => {
        fetchServices();
    }, []);

    useEffect(() => {
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const filtered = services.filter(service =>
                service.service_name.toLowerCase().includes(query) ||
                (service.description && service.description.toLowerCase().includes(query))
            );
            setFilteredServices(filtered);
        } else {
            setFilteredServices(services);
        }
    }, [searchQuery, services]);

    const handleCreate = () => {
        setModalMode('create');
        setSelectedService(null);
        setFormData({
            service_name: '',
            description: '',
            service_image: '',
            prices: [{ duration: 60, price: 0 }]
        });
        setModalVisible(true);
    };

    const handleEdit = (service: Service) => {
        setModalMode('edit');
        setSelectedService(service);
        setFormData({
            service_name: service.service_name,
            description: service.description || '',
            service_image: service.service_image || '',
            prices: service.prices.length > 0 ? [...service.prices] : [{ duration: 60, price: 0 }]
        });
        setModalVisible(true);
    };

    const handleDelete = (service: Service) => {
        Alert.alert(
            'Hapus Layanan',
            `Apakah Anda yakin ingin menghapus layanan "${service.service_name}"?`,
            [
                { text: 'Batal', style: 'cancel' },
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const response = await deleteService(service.id);
                            if (response.success) {
                                Alert.alert('Sukses', 'Layanan berhasil dihapus');
                                fetchServices();
                            } else {
                                Alert.alert('Error', response.message);
                            }
                        } catch (error: any) {
                            Alert.alert('Error', error.message || 'Gagal menghapus layanan');
                        }
                    }
                }
            ]
        );
    };

    const handleSubmit = async () => {
        // Cegah multiple submit
        if (isSubmittingRef.current) return;

        // Validasi
        if (!formData.service_name.trim()) {
            Alert.alert('Error', 'Nama layanan wajib diisi');
            return;
        }

        if (!formData.prices || formData.prices.length === 0) {
            Alert.alert('Error', 'Minimal satu harga wajib diisi');
            return;
        }

        for (const price of formData.prices) {
            if (!price.duration || price.duration <= 0) {
                Alert.alert('Error', 'Durasi harus diisi dengan angka positif');
                return;
            }
            if (!price.price || price.price <= 0) {
                Alert.alert('Error', 'Harga harus diisi dengan angka positif');
                return;
            }
        }

        isSubmittingRef.current = true;
        setSubmitting(true);

        try {
            let response;
            if (modalMode === 'create') {
                response = await createService(formData);
            } else {
                response = await updateService(selectedService!.id, formData);
            }

            if (response.success) {
                Alert.alert('Sukses', modalMode === 'create' ? 'Layanan berhasil ditambahkan' : 'Layanan berhasil diupdate');
                // Tutup modal terlebih dahulu
                setModalVisible(false);
                // Kemudian refresh data
                await fetchServices();
            } else {
                Alert.alert('Error', response.message);
            }
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Terjadi kesalahan');
        } finally {
            setSubmitting(false);
            isSubmittingRef.current = false;
        }
    };

    const addPriceField = () => {
        setFormData(prev => ({
            ...prev,
            prices: [...prev.prices, { duration: 60, price: 0 }]
        }));
    };

    const removePriceField = (index: number) => {
        if (formData.prices.length === 1) {
            Alert.alert('Info', 'Minimal satu harga harus diisi');
            return;
        }
        setFormData(prev => ({
            ...prev,
            prices: prev.prices.filter((_, i) => i !== index)
        }));
    };

    const updatePrice = (index: number, field: keyof Price, value: string) => {
        const numValue = parseFloat(value) || 0;
        setFormData(prev => ({
            ...prev,
            prices: prev.prices.map((price, i) =>
                i === index ? { ...price, [field]: field === 'duration' ? Math.floor(numValue) : numValue } : price
            )
        }));
    };

    const closeModal = () => {
        setModalVisible(false);
    };

    const renderServiceCard = ({ item }: { item: Service }) => (
        <TouchableOpacity style={styles.serviceCard} onPress={() => handleEdit(item)} activeOpacity={0.7}>
            <View style={styles.cardHeader}>
                {item.service_image ? (
                    <Image source={{ uri: item.service_image }} style={styles.serviceImage} />
                ) : (
                    <View style={styles.serviceImagePlaceholder}>
                        <Ionicons name="image-outline" size={24} color="#999" />
                    </View>
                )}
                <View style={styles.serviceInfo}>
                    <Text style={styles.serviceName}>{item.service_name}</Text>
                    <Text style={styles.serviceDescription} numberOfLines={2}>
                        {item.description || 'Tidak ada deskripsi'}
                    </Text>
                </View>
            </View>

            <View style={styles.cardBody}>
                <View style={styles.priceContainer}>
                    <Text style={styles.priceLabel}>Harga:</Text>
                    <View style={styles.priceList}>
                        {item.prices.map((price, idx) => (
                            <View key={idx} style={styles.priceChip}>
                                <Text style={styles.priceChipText}>
                                    {price.duration} menit - {formatCurrency(price.price)}
                                </Text>
                            </View>
                        ))}
                        {item.prices.length === 0 && (
                            <Text style={styles.noPriceText}>Belum ada harga</Text>
                        )}
                    </View>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <Text style={styles.createdAt}>Dibuat: {formatDate(item.created_at)}</Text>
                <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => handleDelete(item)}
                >
                    <Ionicons name="trash-outline" size={18} color="#FFF" />
                    <Text style={styles.deleteButtonText}>Hapus</Text>
                </TouchableOpacity>
            </View>
        </TouchableOpacity>
    );

    const ServiceFormModal = () => (
        <Modal
            animationType="slide"
            transparent={true}
            visible={modalVisible}
            onRequestClose={closeModal}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>
                            {modalMode === 'create' ? 'Tambah Layanan Baru' : 'Edit Layanan'}
                        </Text>
                        <TouchableOpacity onPress={closeModal}>
                            <Ionicons name="close" size={24} color="#333" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.modalScroll}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        {/* Nama Layanan */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Nama Layanan <Text style={styles.required}>*</Text></Text>
                            <TextInput
                                style={styles.formInput}
                                placeholder="Contoh: Pijat Tradisional"
                                value={formData.service_name}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, service_name: text }))}
                                placeholderTextColor="#999"
                            />
                        </View>

                        {/* Deskripsi */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Deskripsi</Text>
                            <TextInput
                                style={[styles.formInput, styles.textArea]}
                                placeholder="Deskripsi layanan..."
                                value={formData.description}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, description: text }))}
                                multiline
                                numberOfLines={4}
                                textAlignVertical="top"
                                placeholderTextColor="#999"
                            />
                        </View>

                        {/* URL Gambar */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>URL Gambar</Text>
                            <TextInput
                                style={styles.formInput}
                                placeholder="https://example.com/image.jpg"
                                value={formData.service_image}
                                onChangeText={(text) => setFormData(prev => ({ ...prev, service_image: text }))}
                                placeholderTextColor="#999"
                                autoCapitalize="none"
                            />
                        </View>

                        {/* Harga */}
                        <View style={styles.formGroup}>
                            <Text style={styles.formLabel}>Harga Layanan <Text style={styles.required}>*</Text></Text>
                            {formData.prices.map((price, index) => (
                                <View key={index} style={styles.priceRow}>
                                    <View style={styles.priceField}>
                                        <Text style={styles.priceFieldLabel}>Durasi (menit)</Text>
                                        <TextInput
                                            style={styles.priceInput}
                                            keyboardType="numeric"
                                            value={price.duration.toString()}
                                            onChangeText={(text) => updatePrice(index, 'duration', text)}
                                            placeholder="60"
                                            placeholderTextColor="#999"
                                        />
                                    </View>
                                    <View style={styles.priceField}>
                                        <Text style={styles.priceFieldLabel}>Harga (Rp)</Text>
                                        <TextInput
                                            style={styles.priceInput}
                                            keyboardType="numeric"
                                            value={price.price.toString()}
                                            onChangeText={(text) => updatePrice(index, 'price', text)}
                                            placeholder="100000"
                                            placeholderTextColor="#999"
                                        />
                                    </View>
                                    <TouchableOpacity
                                        style={styles.removePriceButton}
                                        onPress={() => removePriceField(index)}
                                    >
                                        <Ionicons name="close-circle" size={24} color="#FF3B30" />
                                    </TouchableOpacity>
                                </View>
                            ))}
                            <TouchableOpacity style={styles.addPriceButton} onPress={addPriceField}>
                                <Ionicons name="add-circle-outline" size={20} color="#FF0000" />
                                <Text style={styles.addPriceButtonText}>Tambah Harga</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Preview Harga */}
                        {formData.prices.length > 0 && (
                            <View style={styles.pricePreview}>
                                <Text style={styles.pricePreviewTitle}>Preview Harga:</Text>
                                {formData.prices.map((price, idx) => (
                                    <Text key={idx} style={styles.pricePreviewText}>
                                        • {price.duration} menit: {formatCurrency(price.price)}
                                    </Text>
                                ))}
                            </View>
                        )}
                    </ScrollView>

                    <View style={styles.modalFooter}>
                        <TouchableOpacity
                            style={[styles.modalButton, styles.cancelButton]}
                            onPress={closeModal}
                        >
                            <Text style={styles.cancelButtonText}>Batal</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.modalButton, styles.submitButton]}
                            onPress={handleSubmit}
                            disabled={submitting}
                        >
                            {submitting ? (
                                <ActivityIndicator size="small" color="#FFF" />
                            ) : (
                                <Text style={styles.submitButtonText}>
                                    {modalMode === 'create' ? 'Simpan' : 'Update'}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );

    if (loading && !refreshing) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#FF0000" />
                <Text style={styles.loadingText}>Memuat data layanan...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Manajemen Layanan</Text>
                <Text style={styles.headerSubtitle}>Kelola layanan yang tersedia</Text>
            </View>

            <View style={styles.searchContainer}>
                <Ionicons name="search-outline" size={20} color="#999" />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Cari layanan berdasarkan nama..."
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

            <TouchableOpacity style={styles.addButton} onPress={handleCreate}>
                <Ionicons name="add-circle-outline" size={24} color="#FFF" />
                <Text style={styles.addButtonText}>Tambah Layanan Baru</Text>
            </TouchableOpacity>

            <FlatList
                data={filteredServices}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderServiceCard}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF0000']} />
                }
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="medkit-outline" size={64} color="#ccc" />
                        <Text style={styles.emptyTitle}>Tidak Ada Layanan</Text>
                        <Text style={styles.emptyText}>
                            {searchQuery ? 'Tidak ada layanan yang sesuai dengan pencarian' : 'Belum ada layanan yang ditambahkan'}
                        </Text>
                        <TouchableOpacity style={styles.emptyAddButton} onPress={handleCreate}>
                            <Text style={styles.emptyAddButtonText}>+ Tambah Layanan</Text>
                        </TouchableOpacity>
                    </View>
                }
            />

            <ServiceFormModal />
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
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FF0000',
        marginHorizontal: 16,
        marginBottom: 16,
        paddingVertical: 12,
        borderRadius: 12,
        gap: 8,
    },
    addButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
    listContent: {
        paddingBottom: 20,
    },
    serviceCard: {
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
        gap: 12,
    },
    serviceImage: {
        width: 60,
        height: 60,
        borderRadius: 10,
        backgroundColor: '#F8F9FA',
    },
    serviceImagePlaceholder: {
        width: 60,
        height: 60,
        borderRadius: 10,
        backgroundColor: '#F8F9FA',
        justifyContent: 'center',
        alignItems: 'center',
    },
    serviceInfo: {
        flex: 1,
    },
    serviceName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000',
        marginBottom: 4,
    },
    serviceDescription: {
        fontSize: 13,
        color: '#666',
        lineHeight: 18,
    },
    cardBody: {
        paddingHorizontal: 16,
        paddingBottom: 12,
    },
    priceContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    priceLabel: {
        fontSize: 13,
        fontWeight: '500',
        color: '#666',
        width: 45,
    },
    priceList: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    priceChip: {
        backgroundColor: '#F8F9FA',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    priceChipText: {
        fontSize: 12,
        color: '#FF0000',
        fontWeight: '500',
    },
    noPriceText: {
        fontSize: 12,
        color: '#999',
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
    createdAt: {
        fontSize: 11,
        color: '#999',
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FF3B30',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        gap: 4,
    },
    deleteButtonText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '600',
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
    emptyAddButton: {
        marginTop: 20,
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: '#FF0000',
        borderRadius: 8,
    },
    emptyAddButtonText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '600',
    },
    // Modal Styles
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
    modalScroll: {
        padding: 16,
    },
    formGroup: {
        marginBottom: 20,
    },
    formLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
    },
    required: {
        color: '#FF3B30',
    },
    formInput: {
        borderWidth: 1,
        borderColor: '#E5E5EA',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: '#000',
        backgroundColor: '#F8F9FA',
    },
    textArea: {
        minHeight: 80,
        textAlignVertical: 'top',
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        marginBottom: 12,
    },
    priceField: {
        flex: 1,
    },
    priceFieldLabel: {
        fontSize: 12,
        color: '#666',
        marginBottom: 4,
    },
    priceInput: {
        borderWidth: 1,
        borderColor: '#E5E5EA',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 14,
        color: '#000',
        backgroundColor: '#F8F9FA',
    },
    removePriceButton: {
        padding: 4,
        marginBottom: 4,
    },
    addPriceButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 8,
    },
    addPriceButtonText: {
        color: '#FF0000',
        fontSize: 14,
        fontWeight: '500',
    },
    pricePreview: {
        backgroundColor: '#F8F9FA',
        padding: 12,
        borderRadius: 10,
        marginBottom: 20,
    },
    pricePreviewTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
    },
    pricePreviewText: {
        fontSize: 13,
        color: '#666',
        marginBottom: 4,
    },
    modalFooter: {
        flexDirection: 'row',
        gap: 12,
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: '#F2F2F7',
    },
    modalButton: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
    cancelButton: {
        backgroundColor: '#F8F9FA',
        borderWidth: 1,
        borderColor: '#E5E5EA',
    },
    cancelButtonText: {
        color: '#666',
        fontSize: 16,
        fontWeight: '500',
    },
    submitButton: {
        backgroundColor: '#FF0000',
    },
    submitButtonText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: '600',
    },
});