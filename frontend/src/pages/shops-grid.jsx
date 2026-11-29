import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Star, MapPin, Heart, ArrowUpDown, ChevronLeft, ChevronRight, SlidersHorizontal, X, Map, Loader2, Navigation, MapPinOff, RotateCcw, Sparkles, Scissors, Palette, Flame, Sparkle, Smile, Crown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { State, City } from 'country-state-city';
import axiosInstance from '../api/axiosConfig';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useNotification } from '../context/NotificationContext';
import { useCityResolution } from '../hooks/useCityResolution';
import { getDynamicCities } from '../data/featuredCities.js';
import { SalonCardSkeleton } from '../components/skeletons/index.jsx';
import salonPlaceholder from '../assets/salon1.jpg';
import useDocumentTitle from '../hooks/useDocumentTitle';

const SERVICE_CATEGORIES = [
    { id: "all", label: "All Services", icon: Sparkles, iconClass: "text-amber-500" },
    { id: "haircut", label: "Haircut", icon: Scissors, iconClass: "text-rose-500" },
    { id: "colour", label: "Colour", icon: Palette, iconClass: "text-indigo-500" },
    { id: "spa", label: "Spa", icon: Flame, iconClass: "text-amber-600" },
    { id: "nails", label: "Nails", icon: Sparkle, iconClass: "text-purple-500" },
    { id: "facial", label: "Facial", icon: Smile, iconClass: "text-emerald-500" },
    { id: "bridal", label: "Bridal", icon: Crown, iconClass: "text-pink-500" },
];


export function Shops() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const socket = useSocket();
    const { showNotification } = useNotification();
    const [searchParams, setSearchParams] = useSearchParams();
    const cityParam = searchParams.get("city") || "";
    useDocumentTitle(cityParam ? `Salons in ${cityParam}` : "Discover Salons", "Explore verified top-rated salons, filter by city or service, and book instant grooming appointments on SalonNow.");
    const stateParam = searchParams.get("state") || "";
    const categoryParam = searchParams.get("category") || "";
    const topRatedParam = searchParams.get("topRated") === "true";
    const sortByParam = searchParams.get("sortBy") || "rating";

    const {
        resolvedCity,
        selectCity,
        detectLocation,
        detectingLocation,
    } = useCityResolution();

    const [salons, setSalons] = useState([]);
    useEffect(() => {
        if (!socket || salons.length === 0) return undefined;
        const ids = salons.map((salon) => salon._id).filter(Boolean);
        ids.forEach((salonId) => socket.emit('joinSalon', salonId));
        const updateSeats = (status) => setSalons((current) => current.map((salon) => String(salon._id) === String(status?.salonId)
            ? { ...salon, totalSeats: status.totalSeats, availableSeats: status.availableSeats }
            : salon));
        socket.on('seatStatusUpdated', updateSeats);
        return () => {
            socket.off('seatStatusUpdated', updateSeats);
            ids.forEach((salonId) => socket.emit('leaveSalon', salonId));
        };
    }, [socket, salons]);
    const [userFavorites, setUserFavorites] = useState([]);
    const [cityQuery, setCityQuery] = useState(cityParam || resolvedCity || "");
    const [selectedCategory, setSelectedCategory] = useState(categoryParam);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const categoryBarRef = useRef(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Independent Preferences
    const [preferTopRated, setPreferTopRated] = useState(topRatedParam);
    const [sortBy, setSortBy] = useState(sortByParam);
    const [sortOrder, setSortOrder] = useState("asc");

    const [isSortModalOpen, setIsSortModalOpen] = useState(false);

    const hasActiveFilters = Boolean(
        (selectedCategory && selectedCategory !== "all") ||
        (categoryParam && categoryParam !== "all") ||
        cityParam ||
        stateParam ||
        preferTopRated ||
        (sortBy && sortBy !== "rating")
    );

    // Restore selectedState from URL on mount (so reload keeps filter working)
    const getInitialState = () => {
        if (!stateParam) return null;
        const found = State.getStatesOfCountry('IN').find(
            s => s.name.toLowerCase() === stateParam.toLowerCase()
        );
        return found || null;
    };

    // Smart Location State (Modal Internal)
    const [selectedState, setSelectedState] = useState(getInitialState); // { name, isoCode }
    const [stateSearch, setStateSearch] = useState(stateParam || "");
    const [citySearch, setCitySearch] = useState(cityParam || "");
    const [isStateListOpen, setIsStateListOpen] = useState(false);
    const [isCityListOpen, setIsCityListOpen] = useState(false);

    const dropdownRef = useRef(null);
    const stateListRef = useRef(null);
    const cityListRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                // Reserved for future dropdowns
            }
            if (stateListRef.current && !stateListRef.current.contains(event.target)) {
                setIsStateListOpen(false);
            }
            if (cityListRef.current && !cityListRef.current.contains(event.target)) {
                setIsCityListOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const fetchSalons = async (
        targetCity = cityQuery,
        targetCategory = selectedCategory,
        targetState = selectedState,
        targetPage = currentPage
    ) => {
        setLoading(true);
        setError("");
        try {
            const params = {
                limit: 12,
                page: targetPage,
                city: targetCity,
                category: targetCategory || undefined,
                search: targetState || stateParam,
                sortBy: sortBy,
                sortOrder: sortOrder,
                topRated: preferTopRated
            };
            const response = await axiosInstance.get("/salons", { params });
            if (response.data.success) {
                setSalons(response.data.data.salons);
                setTotalPages(response.data.data.pagination.totalPages);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } catch (err) {
            setError(err.response?.data?.message || "Failed to find salons matching your criteria.");
        } finally {
            setLoading(false);
        }
    };

    const handleToggleFavorite = async (e, salonId) => {
        e.stopPropagation();
        if (!user) {
            showNotification("Please log in to save favorites.", "error");
            navigate("/login");
            return;
        }
        try {
            const response = await axiosInstance.post(`/users/favorites/${salonId}`);
            if (response.data.success) {
                const isFavorited = response.data.data.isFavorited;
                if (isFavorited) {
                    setUserFavorites(prev => [...prev, salonId]);
                    showNotification("Added to favorites!", "success");
                } else {
                    setUserFavorites(prev => prev.filter(id => id !== salonId));
                    showNotification("Removed from favorites.", "info");
                }
            }
        } catch (error) {
            showNotification("Failed to update favorites.", "error");
        }
    };

    useEffect(() => {
        const fetchUserFavorites = async () => {
            if (user) {
                try {
                    const response = await axiosInstance.get("/users/favorites");
                    if (response.data.success) {
                        const favoriteIds = response.data.data.favorites.map(f => f._id || f);
                        setUserFavorites(favoriteIds);
                    }
                } catch (error) {
                    if (error.response?.status === 401) {
                        // Logout if session expired to keep UI in sync
                        showNotification("Session expired. Please login again.", "info");
                    }
                }
            } else {
                setUserFavorites([]);
            }
        };
        fetchUserFavorites();
    }, [user]);

    // Keep local query state in sync with URL
    useEffect(() => {
        setCityQuery(cityParam || "");
        setStateSearch(stateParam || "");
        setCitySearch(cityParam || "");
        setSelectedCategory(categoryParam || "");
        // Only reset preferences if no params exist (indicates a fresh discovery click)
        if (!cityParam && !stateParam && !categoryParam) {
            setPreferTopRated(false);
            setSortBy("rating");
        }
    }, [cityParam, stateParam, categoryParam]);

    // Reset to first page when search filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [cityParam, stateParam, categoryParam, sortBy, sortOrder, preferTopRated]);

    // Fetch salons when search, state, category, sorting, or page changes
    useEffect(() => {
        fetchSalons(cityParam, categoryParam, stateParam, currentPage);
    }, [cityParam, stateParam, categoryParam, sortBy, sortOrder, currentPage, preferTopRated]);

    const handleCategoryToggle = (categoryId) => {
        const nextCategory = (selectedCategory === categoryId || categoryId === "all") ? "" : categoryId;
        setSelectedCategory(nextCategory);
        setSearchParams((prev) => {
            const nextParams = new URLSearchParams(prev);
            if (nextCategory) {
                nextParams.set("category", nextCategory);
            } else {
                nextParams.delete("category");
            }
            nextParams.set("page", "1");
            return nextParams;
        });
    };

    const handleSearch = (e) => {
        e.preventDefault();
        if (cityQuery) selectCity(cityQuery);
        setSearchParams(prev => {
            const newParams = new URLSearchParams(prev);
            if (cityQuery) {
                newParams.set("city", cityQuery);
            } else {
                newParams.delete("city");
            }
            if (selectedCategory) {
                newParams.set("category", selectedCategory);
            }
            newParams.set("page", "1");
            return newParams;
        });
    };

    const handleUseMyLocation = async () => {
        const res = await detectLocation();
        if (res?.success) {
            setCityQuery(res.city);
            setSearchParams((prev) => {
                const nextParams = new URLSearchParams(prev);
                nextParams.set("city", res.city);
                nextParams.set("page", "1");
                return nextParams;
            });
            showNotification(`Showing salons near ${res.city}`, "success");
        } else {
            showNotification("Could not detect location.", "error");
        }
    };

    return (
        <div className="shops-page w-full min-h-screen bg-[#FBFBFA]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center pt-[72px] pb-3 md:pt-[80px] md:pb-4">
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2 leading-tight">
                        Explore <span className="text-[#D4AF37]">Salons</span>
                    </h1>
                    <p className="text-gray-500 text-xs sm:text-sm max-w-md mx-auto mb-6">
                        {cityParam ? `Showing curated salons in ${cityParam}` : "Discover top-rated salons, live seat availability, and book in seconds"}
                    </p>

                    {/* Search Bar & Unified Filter Trigger */}
                    <div className="flex items-center justify-center gap-3 md:gap-4 max-w-3xl mx-auto w-full px-0">
                        <form onSubmit={handleSearch} noValidate className="flex items-center justify-between gap-1 flex-1 bg-white/95 backdrop-blur-md p-1 md:p-1.5 rounded-xl shadow-soft-sm border border-stone-200/60 ring-2 ring-stone-900/5">
                            <div className="flex items-center flex-1 px-3 md:px-5 gap-2">
                                <MapPin className="text-[#D4AF37] w-4 h-4 shrink-0" />
                                <input
                                    type="text"
                                    placeholder="Search by city..."
                                    value={cityQuery}
                                    onChange={(e) => setCityQuery(e.target.value)}
                                    className="w-full outline-none text-gray-700 placeholder-gray-400 text-xs md:text-sm font-medium py-1.5 bg-transparent"
                                />
                                {cityQuery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCityQuery("");
                                            setSearchParams((prev) => {
                                                const p = new URLSearchParams(prev);
                                                p.delete("city");
                                                return p;
                                            });
                                        }}
                                        className="text-gray-400 hover:text-gray-600 p-1"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Location Trigger (Desktop) */}
                            <button
                                type="button"
                                onClick={handleUseMyLocation}
                                disabled={detectingLocation}
                                title="Use my current location"
                                className="hidden md:flex p-2 md:px-3 text-xs text-gray-500 hover:text-[#D4AF37] hover:bg-gray-50 rounded-lg items-center gap-1 transition-colors"
                            >
                                {detectingLocation ? (
                                    <Loader2 size={14} className="animate-spin text-[#D4AF37]" />
                                ) : (
                                    <Navigation size={14} />
                                )}
                                <span>Near me</span>
                            </button>

                            <button
                                type="submit"
                                disabled={loading}
                                className="shrink-0 bg-[#1A1A1A] text-white p-2.5 md:px-6 md:py-3 rounded-xl font-bold text-xs hover:bg-black active:scale-95 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
                            >
                                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : (
                                    <>
                                        <div className="hidden md:flex items-center gap-1.5"><Search className="w-4 h-4" /><span>Search Salons</span></div>
                                        <div className="md:hidden flex items-center gap-1.5 px-2">
                                            <Search className="w-4 h-4" />
                                            <span className="sm:hidden font-bold">Search</span>
                                        </div>
                                    </>
                                )}
                            </button>
                        </form>

                        {/* Mobile: Location Trigger Button Only Icon (Screen < 768px, replaces filter button) */}
                        <button
                            type="button"
                            title="Detect my location"
                            onClick={handleUseMyLocation}
                            disabled={detectingLocation}
                            className="md:hidden w-12 h-12 flex items-center justify-center rounded-xl transition-all border shrink-0 bg-white text-gray-700 border-stone-200/60 shadow-soft-sm ring-2 ring-stone-900/5 hover:border-gray-200 active:scale-95 disabled:opacity-60"
                        >
                            {detectingLocation ? (
                                <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                            ) : (
                                <Navigation className="w-4 h-4 text-[#8a6500] fill-[#8a6500]/20" />
                            )}
                        </button>

                        {/* Desktop: Unified Filter/Sort Button (Screen >= 768px) */}
                        <button
                            type="button"
                            title="Discovery Settings"
                            onClick={() => setIsSortModalOpen(true)}
                            className={`hidden md:flex w-14 h-14 items-center justify-center rounded-xl transition-all border shrink-0 relative ${isSortModalOpen
                                ? "bg-[#1A1A1A] text-white border-[#1A1A1A] shadow-md ring-4 ring-[#1A1A1A]/5"
                                : "bg-white text-gray-700 border-gray-100 shadow-sm ring-4 ring-[#1A1A1A]/5 hover:border-gray-200"
                                }`}
                        >
                            <SlidersHorizontal className={`w-5 h-5 ${stateParam ? "text-[#D4AF37]" : ""}`} />
                            {stateParam && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#D4AF37] text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                                    !
                                </span>
                            )}
                        </button>
                    </div>


                </div>

                {/* Sprint 2.1 (M1): Airbnb-style Horizontally Scrollable Visual Category Bar */}
                <div className="sticky top-16 md:top-20 z-20 bg-white/95 backdrop-blur-md pt-3 pb-3 border-y border-gray-100 shadow-xs mb-8">
                    <div className="relative flex items-center max-w-full">
                        {/* Scroll Left */}
                        <button
                            type="button"
                            aria-label="Scroll left categories"
                            onClick={() => categoryBarRef.current?.scrollBy({ left: -220, behavior: 'smooth' })}
                            className="hidden md:flex absolute -left-2 z-10 w-8 h-8 rounded-full bg-white shadow-md border border-gray-200 items-center justify-center hover:bg-gray-50 text-gray-700 active:scale-95 transition-all"
                        >
                            <ChevronLeft size={16} />
                        </button>

                        {/* Chips container */}
                        <div 
                            ref={categoryBarRef}
                            className="flex items-center gap-2.5 overflow-x-auto scroll-smooth py-1 px-2 no-scrollbar w-full"
                            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                        >
                            {SERVICE_CATEGORIES.map((cat) => {
                                const isActive = (cat.id === "all" && !selectedCategory) || (selectedCategory === cat.id);
                                const CategoryIcon = cat.icon;
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => handleCategoryToggle(cat.id)}
                                        className={`group shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs md:text-sm font-semibold transition-all active:scale-95 border ${
                                            isActive
                                                ? 'bg-[#1a1a1a] text-white border-[#1a1a1a] shadow-md ring-2 ring-[#D4AF37]/40'
                                                : 'bg-gray-50/80 hover:bg-gray-100 border-gray-200/70 text-gray-700 hover:text-black'
                                        }`}
                                    >
                                        <CategoryIcon className={`w-4 h-4 ${cat.iconClass}`} aria-hidden="true" />
                                        <span>{cat.label}</span>
                                        {isActive && cat.id !== "all" && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] ml-0.5 animate-pulse" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Scroll Right */}
                        <button
                            type="button"
                            aria-label="Scroll right categories"
                            onClick={() => categoryBarRef.current?.scrollBy({ left: 220, behavior: 'smooth' })}
                            className="hidden md:flex absolute -right-2 z-10 w-8 h-8 rounded-full bg-white shadow-md border border-gray-200 items-center justify-center hover:bg-gray-50 text-gray-700 active:scale-95 transition-all"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>

                {/* Streamlined Results Summary Bar */}
                {hasActiveFilters && (
                    <div className="my-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-gray-500">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-gray-900">
                                {loading ? "Searching..." : `${salons.length} ${salons.length === 1 ? "salon" : "salons"} available`}
                            </span>
                            {cityParam && (
                                <span className="text-[#8a6500] font-medium">in {cityParam}</span>
                            )}
                            {selectedCategory && (
                                <span className="inline-flex items-center gap-1.5 bg-amber-50 text-[#8a6500] border border-amber-200/60 px-2.5 py-0.5 rounded-lg font-semibold text-xs">
                                    <span>{SERVICE_CATEGORIES.find(c => c.id === selectedCategory)?.label || selectedCategory}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleCategoryToggle("all")}
                                        className="hover:text-black transition-colors"
                                        aria-label="Remove category filter"
                                    >
                                        <X size={11} />
                                    </button>
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                handleCategoryToggle("all");
                                setPreferTopRated(false);
                                setSortBy("rating");
                                setCityQuery("");
                                setStateSearch("");
                                setCitySearch("");
                                setSelectedState(null);
                                setSearchParams(new URLSearchParams());
                            }}
                            className="text-xs font-semibold text-gray-500 hover:text-gray-900 transition-colors"
                        >
                            Reset filters
                        </button>
                    </div>
                )}

                {/* Discovery Settings Modal */}
                <AnimatePresence>
                    {isSortModalOpen && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6 bg-black/80 backdrop-blur-xl"
                            onClick={() => setIsSortModalOpen(false)}
                        >
                            <motion.div
                                initial={{ scale: 0.9, y: 20, opacity: 0 }}
                                animate={{ scale: 1, y: 0, opacity: 1 }}
                                exit={{ scale: 0.9, y: 20, opacity: 0 }}
                                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                                className="bg-white w-full max-w-md rounded-xl overflow-hidden shadow-2xl relative"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Modal Header */}
                                <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-gray-50">
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-900 tracking-tight mb-4">Discovery Settings</h2>
                                        <p className="text-gray-400 text-xs font-medium mt-1">Refine your search</p>
                                    </div>
                                    <button
                                        onClick={() => setIsSortModalOpen(false)}
                                        className="w-10 h-10 flex items-center justify-center bg-gray-50 rounded-full text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all"
                                    >
                                        <X size={20} />
                                    </button>
                                </div>

                                <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto no-scrollbar">
                                    {/* Location Selectors (Form + Dropdown) */}
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-2 px-1">
                                            <MapPin size={14} className="text-[#D4AF37]" />
                                            <h3 className="text-[11px] font-semibold text-gray-900 leading-tight">Discovery Location</h3>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            {/* State Selector */}
                                            <div className="relative" ref={stateListRef}>
                                                <label className="text-[10px] font-bold text-gray-400 pl-1 mb-1 block">State</label>
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        placeholder="State..."
                                                        value={stateSearch}
                                                        onChange={(e) => {
                                                            setStateSearch(e.target.value);
                                                            setIsStateListOpen(true);
                                                        }}
                                                        onFocus={() => setIsStateListOpen(true)}
                                                        className="w-full bg-white border border-gray-100 px-4 py-3 rounded-lg text-sm font-medium focus:ring-2 focus:ring-[#D4AF37]/20 focus:border-[#D4AF37] outline-none transition-all pr-10"
                                                    />
                                                    <Search size={12} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-300" />
                                                </div>

                                                <AnimatePresence>
                                                    {isStateListOpen && (
                                                        <motion.div
                                                            initial={{ opacity: 0, y: -10 }}
                                                            animate={{ opacity: 1, y: 0 }}
                                                            exit={{ opacity: 0, y: -10 }}
                                                            className="absolute z-[110] left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto no-scrollbar"
                                                        >
                                                            {State.getStatesOfCountry('IN')
                                                                .filter(s => s.name.toLowerCase().includes(stateSearch.toLowerCase()))
                                                                .map(state => (
                                                                    <button
                                                                        key={state.isoCode}
                                                                        onClick={() => {
                                                                            setSelectedState(state);
                                                                            setStateSearch(state.name);
                                                                            setIsStateListOpen(false);
                                                                            setCitySearch(""); // Clear city on state change
                                                                        }}
                                                                        className="w-full text-left px-5 py-3 text-sm hover:bg-gray-50 transition-colors font-medium text-gray-700 block border-b border-gray-50 last:border-0"
                                                                    >
                                                                        {state.name}
                                                                    </button>
                                                                ))
                                                            }
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>

                                            {/* City Selector */}
                                            <div className="relative" ref={cityListRef}>
                                                <label className="text-[10px] font-bold text-gray-400 pl-1 mb-1 block">City</label>
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        placeholder={selectedState ? "City..." : "Wait..."}
                                                        disabled={!selectedState}
                                                        value={citySearch}
                                                        onChange={(e) => {
                                                            setCitySearch(e.target.value);
                                                            setIsCityListOpen(true);
                                                        }}
                                                        onFocus={() => setIsCityListOpen(true)}
                                                        className="w-full bg-white border border-gray-100 px-4 py-3 rounded-lg text-sm font-medium focus:ring-2 focus:ring-[#D4AF37]/20 focus:border-[#D4AF37] outline-none transition-all pr-10 disabled:bg-gray-50 disabled:cursor-not-allowed"
                                                    />
                                                    <Map size={12} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-300" />
                                                </div>

                                                <AnimatePresence>
                                                    {isCityListOpen && selectedState && (
                                                        <motion.div
                                                            initial={{ opacity: 0, y: -10 }}
                                                            animate={{ opacity: 1, y: 0 }}
                                                            exit={{ opacity: 0, y: -10 }}
                                                            className="absolute z-[110] left-0 right-0 mt-2 bg-white border border-gray-100 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto no-scrollbar"
                                                        >
                                                            {City.getCitiesOfState('IN', selectedState.isoCode)
                                                                .filter(c => c.name.toLowerCase().includes(citySearch.toLowerCase()))
                                                                .map(city => (
                                                                    <button
                                                                        key={city.name}
                                                                        onClick={() => {
                                                                            setCitySearch(city.name);
                                                                            setIsCityListOpen(false);
                                                                        }}
                                                                        className="w-full text-left px-5 py-3 text-sm hover:bg-gray-50 transition-colors font-medium text-gray-700 block border-b border-gray-50 last:border-0"
                                                                    >
                                                                        {city.name}
                                                                    </button>
                                                                ))
                                                            }
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Preference Sections - Independent Selection */}
                                    <div className="space-y-4 pt-4 border-t border-gray-50">
                                        <div className="flex items-center gap-2 px-1">
                                            <SlidersHorizontal size={14} className="text-[#D4AF37]" />
                                            <h3 className="text-[11px] font-semibold text-gray-900 leading-tight">Service Preferences</h3>
                                        </div>

                                        <div className="grid grid-cols-1 gap-2">
                                            {/* Top Rated Toggle */}
                                            <button
                                                onClick={() => setPreferTopRated(!preferTopRated)}
                                                className={`w-full px-5 py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-between border ${preferTopRated
                                                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a] shadow-lg'
                                                    : 'bg-white text-gray-600 border-gray-100 hover:bg-gray-50'
                                                    }`}
                                            >
                                                <div className="flex items-center gap-3">
                                                    <Star size={16} className={preferTopRated ? "text-[#D4AF37]" : "text-gray-300"} fill={preferTopRated ? "#D4AF37" : "transparent"} />
                                                    <div className="text-left">
                                                        <p className="leading-none text-xs">Top Rated Salons</p>
                                                        <p className="text-[9px] mt-1 font-medium text-gray-400">4.0+ star ratings</p>
                                                    </div>
                                                </div>
                                                {preferTopRated && <div className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></div>}
                                            </button>

                                            {/* Price Sort Toggle */}
                                            <button
                                                onClick={() => setSortBy(sortBy === "price" ? "rating" : "price")}
                                                className={`w-full px-5 py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-between border ${sortBy === "price"
                                                    ? 'bg-[#1a1a1a] text-white border-[#1a1a1a] shadow-lg'
                                                    : 'bg-white text-gray-600 border-gray-100 hover:bg-gray-50'
                                                    }`}
                                            >
                                                <div className="flex items-center gap-3">
                                                    <ArrowUpDown size={16} className={sortBy === "price" ? "text-[#D4AF37]" : "text-gray-300"} />
                                                    <div className="text-left">
                                                        <p className="leading-none text-xs">Best Value</p>
                                                        <p className="text-[9px] mt-1 font-medium text-gray-400">Lowest price first</p>
                                                    </div>
                                                </div>
                                                {sortBy === "price" && <div className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]"></div>}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Section */}
                                <div className="p-6 bg-gray-50/50 border-t border-gray-100">
                                    <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-gray-100 mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-[#D4AF37] flex items-center justify-center shadow-lg shadow-[#D4AF37]/20">
                                                <span className="text-lg font-sans font-black text-white">{salons.length}</span>
                                            </div>
                                            <div>
                                                <p className="text-[10px] text-[#D4AF37] font-bold leading-none mb-0.5">Total</p>
                                                <p className="text-sm font-bold text-gray-900 leading-none">Salons found</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Apply Button */}
                                    <button
                                        onClick={() => {
                                            setSearchParams(prev => {
                                                const newParams = new URLSearchParams(prev);
                                                if (stateSearch) newParams.set("state", stateSearch);
                                                else newParams.delete("state");
                                                if (citySearch) newParams.set("city", citySearch);
                                                else newParams.delete("city");

                                                newParams.set("topRated", preferTopRated);
                                                newParams.set("sortBy", sortBy);
                                                return newParams;
                                            });
                                            setCityQuery(citySearch);
                                            setIsSortModalOpen(false);
                                        }}
                                        className="w-full bg-[#1a1a1a] text-white py-3.5 rounded-xl font-bold text-xs shadow-xl hover:bg-black active:scale-[0.98] transition-all"
                                    >
                                        Apply Settings
                                    </button>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Salon Grid */}
                <div className="w-full py-6">
                    {loading ? (
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-10">
                            {[...Array(12)].map((_, i) => <SalonCardSkeleton key={i} />)}
                        </div>
                    ) : error ? (
                        <div className="text-center py-10 md:py-12 px-6">
                            <p className="text-red-500 mb-4">{error}</p>
                            <button onClick={() => fetchSalons()} className="bg-amber-50 text-[#D4AF37] px-4 py-2 rounded-lg font-semibold hover:bg-amber-100 transition-colors">Try Again</button>
                        </div>
                    ) : salons.length === 0 ? (
                        <div className="max-w-2xl mx-auto my-12 p-8 md:p-12 text-center bg-gradient-to-b from-gray-50/80 to-white border border-gray-100 rounded-xl shadow-sm">
                            <div className="w-20 h-20 mx-auto mb-6 rounded-xl bg-amber-500/10 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shadow-inner">
                                <MapPinOff size={36} strokeWidth={1.8} />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 tracking-tight mb-3">
                                {cityParam ? `No Salons Found in ${cityParam}` : "No Salons Found"}
                            </h3>
                            <p className="text-gray-500 text-sm md:text-base max-w-md mx-auto leading-relaxed mb-6">
                                We couldn't find any salons matching your current filters or selected city. Try exploring nearby cities or resetting your search.
                            </p>

                            {/* Quick Action CTAs */}
                            <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCityQuery("");
                                        setSelectedCategory("all");
                                        setSearchParams({});
                                    }}
                                    className="px-5 py-2.5 rounded-xl bg-[#1A1A1A] text-white hover:bg-black font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all active:scale-95"
                                >
                                    <RotateCcw size={15} />
                                    <span>Clear Filters</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleUseMyLocation}
                                    disabled={detectingLocation}
                                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-white hover:bg-[#b8962e] font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all active:scale-95 disabled:opacity-50"
                                >
                                    {detectingLocation ? (
                                        <Loader2 size={15} className="animate-spin" />
                                    ) : (
                                        <Navigation size={15} />
                                    )}
                                    <span>Try Nearby City</span>
                                </button>
                            </div>

                            {/* Quick City Pills */}
                            <div className="pt-6 border-t border-gray-100">
                                <p className="text-xs font-medium text-gray-500 mb-3">
                                    Or explore popular salon hubs:
                                </p>
                                <div className="flex flex-wrap justify-center gap-2">
                                    {getDynamicCities(salons).slice(0, 6).map((c) => (
                                        <button
                                            key={c.name}
                                            type="button"
                                            onClick={() => {
                                                setCityQuery(c.name);
                                                selectCity(c.name);
                                                setSearchParams((prev) => {
                                                    const next = new URLSearchParams(prev);
                                                    next.set("city", c.name);
                                                    next.set("page", "1");
                                                    return next;
                                                });
                                            }}
                                            className="px-3 py-1.5 rounded-full text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 transition-colors"
                                        >
                                            {c.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mb-10">
                                {salons.map((salon) => {
                                    const startingPrice = salon.startingPrice ?? (salon.services?.length ? Math.min(...salon.services.map(s => Number(s.price) || Infinity)) : null);
                                    const validPrice = startingPrice != null && startingPrice !== Infinity ? startingPrice : null;
                                    const operatingHours = (salon.openingHours && salon.closingHours) ? `${salon.openingHours} - ${salon.closingHours}` : "9:00 AM - 8:00 PM";

                                    return (
                                        <div key={salon._id} className="salon-card w-full bg-white border border-stone-200/60 rounded-xl overflow-hidden flex flex-col shadow-soft-sm hover:shadow-soft-lg hover:-translate-y-1 transition-all duration-200 group">
                                            <div className="relative h-48 md:h-52 w-full overflow-hidden flex-shrink-0 cursor-pointer" onClick={() => navigate(`/shop/${salon._id}`)}>
                                                <img
                                                    src={salon.images && salon.images.length > 0 ? salon.images[0] : salonPlaceholder}
                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                                    alt={salon.name}
                                                    loading="lazy"
                                                />
                                                <button
                                                    aria-label={`${userFavorites.includes(salon._id) ? 'Remove' : 'Save'} ${salon.name} from favorites`}
                                                    className={`absolute top-3 right-3 w-8 h-8 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-sm transition-all hover:scale-110 active:scale-95 ${userFavorites.includes(salon._id) ? 'text-red-500' : 'text-gray-400 hover:text-red-500'}`}
                                                    onClick={(e) => handleToggleFavorite(e, salon._id)}
                                                >
                                                    <Heart size={16} strokeWidth={userFavorites.includes(salon._id) ? 1.5 : 2} className={userFavorites.includes(salon._id) ? "fill-red-500" : ""} />
                                                </button>
                                                {salon.rating >= 4.5 && (
                                                    <span className="absolute top-3 left-3 bg-white/95 backdrop-blur-sm text-stone-900 border border-stone-200/80 text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                                                        Top Rated
                                                    </span>
                                                )}
                                            </div>
                                            <div className="p-4 flex flex-col flex-1">
                                                {/* Row 1: Title & Rating */}
                                                <div className="flex items-start justify-between gap-2 mb-1">
                                                    <h3
                                                        className="text-base font-semibold text-gray-900 leading-snug cursor-pointer hover:text-[#D4AF37] transition-colors line-clamp-1"
                                                        onClick={() => navigate(`/shop/${salon._id}`)}
                                                        title={salon.name}
                                                    >
                                                        {salon.name}
                                                    </h3>
                                                    <div className="flex items-center gap-1 text-xs font-bold text-gray-900 shrink-0">
                                                        <Star size={13} className="fill-amber-400 text-amber-400" />
                                                        <span>{salon.rating ? Number(salon.rating).toFixed(1) : "New"}</span>
                                                    </div>
                                                </div>

                                                {/* Row 2: Location & Price (Right beneath rating, in address row) */}
                                                <div className="flex items-center justify-between gap-2 text-xs mb-3">
                                                    <p className="text-stone-500 flex items-center gap-1 truncate">
                                                        <MapPin size={12} className="text-[#8a6500] shrink-0" />
                                                        <span className="truncate">{salon.city ? `${salon.city}, India` : (salon.address || "Location not set")}</span>
                                                    </p>
                                                    {validPrice != null ? (
                                                        <span className="text-gray-900 font-semibold shrink-0">
                                                            From ₹{validPrice}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-gray-400 font-medium shrink-0">
                                                            View menu
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Row 3: Footer (Operating timing on left, Seat status on right) */}
                                                <div className="mt-auto pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs">
                                                    <span className="text-gray-500 font-medium text-xs truncate">
                                                        {operatingHours}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80 shrink-0">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                        <span>{Math.max(0, Number(salon.availableSeats) || 0)}/{Math.max(0, Number(salon.totalSeats) || Number(salon.maxConcurrentStaff) || 0)} seats free</span>
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Pagination Controls */}
                            {totalPages > 1 && (
                                <div className="flex items-center justify-center gap-2 py-10 border-t border-gray-100 mt-6">
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                        disabled={currentPage === 1}
                                        className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-all disabled:opacity-30 disabled:cursor-not-allowed group"
                                    >
                                        <ChevronLeft size={20} className="text-gray-600 group-hover:text-[#1a1a1a]" />
                                    </button>

                                    <div className="flex items-center gap-1.5 mx-2">
                                        {[...Array(totalPages)].map((_, i) => {
                                            const pageNumber = i + 1;
                                            // Show only first, last, and pages around current
                                            if (
                                                pageNumber === 1 ||
                                                pageNumber === totalPages ||
                                                (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                                            ) {
                                                return (
                                                    <button
                                                        key={pageNumber}
                                                        onClick={() => setCurrentPage(pageNumber)}
                                                        className={`min-w-[40px] h-10 rounded-full text-sm font-bold transition-all ${currentPage === pageNumber ? 'bg-[#1a1a1a] text-white shadow-lg scale-105' : 'text-gray-500 hover:bg-gray-100'}`}
                                                    >
                                                        {pageNumber}
                                                    </button>
                                                );
                                            } else if (
                                                (pageNumber === 2 && currentPage > 3) ||
                                                (pageNumber === totalPages - 1 && currentPage < totalPages - 2)
                                            ) {
                                                return <span key={pageNumber} className="text-gray-300 px-1">...</span>;
                                            }
                                            return null;
                                        })}
                                    </div>

                                    <button
                                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                        disabled={currentPage === totalPages}
                                        className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-all disabled:opacity-30 disabled:cursor-not-allowed group"
                                    >
                                        <ChevronRight size={20} className="text-gray-600 group-hover:text-[#1a1a1a]" />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}


