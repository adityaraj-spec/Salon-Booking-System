import { useState, useRef, useEffect } from 'react';
import { useLocation, NavLink } from 'react-router-dom';
import { Scissors, LogOut, ChevronDown, User, Calendar, Settings, Menu, X, Bell, CheckCircle2, Clock, LayoutDashboard, Heart, Store } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useUI } from "../context/UIContext";
import { useNotification } from "../context/NotificationContext";
import axiosInstance from "../api/axiosConfig";
import { UpcomingAppointmentBanner } from "./UpcomingAppointmentBanner";
import salonLogo from "/logo.jpg";


export function NavBar() {
    const { user, logout } = useAuth();
    const { navbarTheme } = useUI();
    const socket = useSocket();
    const { showNotification } = useNotification();
    const location = useLocation();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [hasSalon, setHasSalon] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [notificationsBusy, setNotificationsBusy] = useState(false);
    const [markingNotificationIds, setMarkingNotificationIds] = useState(() => new Set());
    const menuRef = useRef(null);
    const notificationsRef = useRef(null);

    // Check if salon owner already has a shop
    useEffect(() => {
        const checkOwnership = async () => {
            if (user?.role === "salonOwner") {
                try {
                    const response = await axiosInstance.get("/salons/owner/my-salon");
                    if (response.data.success && response.data.data) {
                        setHasSalon(true);
                    }
                } catch {
                    // silently fail — hasSalon defaults to false
                }
            }
        };
        checkOwnership();
    }, [user]);

    // Lock body scroll when mobile menu is open
    useEffect(() => {
        if (isMobileMenuOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => { document.body.style.overflow = 'unset'; };
    }, [isMobileMenuOpen]);

    // Track scroll for transparent navbar
    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        // initialize
        handleScroll();
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Close menu when clicking outside
    useEffect(() => {
        function handleClickOutside(event) {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setIsMenuOpen(false);
            }
            if (notificationsRef.current && !notificationsRef.current.contains(event.target)) {
                setIsNotificationsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Fetch notifications
    const fetchNotifications = async () => {
        if (!user) return;
        try {
            const response = await axiosInstance.get("/notifications");
            if (response.data.success) {
                setNotifications(response.data.data);
                setUnreadCount(response.data.data.filter(n => !n.isRead).length);
            }
        } catch (error) {
            // If we get a 401, it means the session cookie is invalid/expired
            if (error.response?.status === 401) {
                console.warn("Notification fetch failed with 401. Session may have expired.");
                // We'll call logout to ensure the frontend state matches the backend
                logout();
            } else {
                // silently fail for other errors
            }
        }
    };

    useEffect(() => {
        if (user) {
            fetchNotifications();
        }
    }, [user]);

    useEffect(() => {
        if (socket) {
            socket.on("newNotification", (notification) => {
                setNotifications(prev => [notification, ...prev]);
                setUnreadCount(prev => prev + 1);

                // Trigger real-time popup
                showNotification(
                    notification.message,
                    notification.type?.includes("confirmed") ? "success" : "info"
                );
            });

            return () => {
                socket.off("newNotification");
            };
        }
    }, [socket]);


    const markAsRead = async (id) => {
        const notification = notifications.find((item) => item._id === id);
        if (!notification || notification.isRead === true || markingNotificationIds.has(id)) return;
        // Optimistic update
        const originalNotifications = [...notifications];
        const originalUnreadCount = unreadCount;

        setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
        setMarkingNotificationIds(prev => new Set(prev).add(id));

        try {
            await axiosInstance.patch(`/notifications/${id}/read`);
            await fetchNotifications();
        } catch (error) {
            console.error("Failed to mark notification as read:", error);
            // Revert state on error
            setNotifications(originalNotifications);
            setUnreadCount(originalUnreadCount);
            showNotification("Failed to update notification. Please try again.", "error");
        } finally {
            setMarkingNotificationIds(prev => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        }
    };

    const markAllAsRead = async () => {
        const hasUnreadNotifications = notifications.some((notification) => notification.isRead !== true);
        if (notificationsBusy || !hasUnreadNotifications) return;
        // Optimistic update
        const originalNotifications = [...notifications];
        const originalUnreadCount = unreadCount;

        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        setUnreadCount(0);

        setNotificationsBusy(true);
        try {
            await axiosInstance.patch("/notifications/mark-all-read");
            await fetchNotifications();
        } catch (error) {
            console.error("Failed to mark all notifications as read:", error);
            // Revert state on error
            setNotifications(originalNotifications);
            setUnreadCount(originalUnreadCount);
            showNotification("Failed to update notifications. Please try again.", "error");
        } finally {
            setNotificationsBusy(false);
        }
    };

    const isLandingPage = location.pathname === '/';
    const isTransparent = isLandingPage && !scrolled;
    const isDark = isTransparent || navbarTheme === 'dark';

    return (
        <>
            <nav className={`fixed top-0 left-0 right-0 z-[100] transition-all duration-300 ${isTransparent
                    ? 'bg-transparent border-transparent'
                    : 'backdrop-blur-md bg-[#FBFBFA]/85 border-b border-[#E7E5E4]/50 shadow-soft-xs'
                }`}>
                <UpcomingAppointmentBanner />
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 md:py-4 flex items-center justify-between">
                    <NavLink to="/" aria-label="SalonNow home" className="flex items-center gap-2.5 group cursor-pointer">
                        <img src={salonLogo} alt="SalonNow" className="w-9 h-9 rounded-full object-cover shadow-sm border border-[#D4AF37]/30 group-hover:scale-105 transition-transform" />
                        <span className={`text-xl md:text-2xl font-sans font-bold tracking-tight transition-colors duration-300 ${isTransparent ? (isDark ? 'text-white' : 'text-gray-900') : 'text-[#1a1a1a]'}`}>
                            Salon<span className="text-[#D4AF37]">Now</span>
                        </span>
                    </NavLink>

                    {/* Desktop Navigation */}
                    <div className="hidden md:flex items-center gap-6">
                        <NavLink to="/home" aria-current={location.pathname === '/home' ? 'page' : undefined} className={`${isTransparent ? (isDark ? 'text-white' : 'text-gray-900') : 'text-[#1a1a1a]'} font-semibold text-sm hover:text-[#8a6500] transition-colors duration-1000`}>
                            Discover
                        </NavLink>

                        {(user?.role === "salonOwner" || user?.role === "super_admin") && (
                            <div className="flex items-center gap-6">
                                {!hasSalon && (
                                    <NavLink to="/create-salon" className={`${isTransparent ? 'bg-white/15 hover:bg-white/25 text-white border border-white/30' : 'bg-[#1a1a1a] hover:bg-black text-white'} px-5 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-2 backdrop-blur-sm`}>
                                        Add your shop
                                    </NavLink>
                                )}
                                <NavLink to="/salon/dashboard" className={`${isTransparent ? 'text-white hover:text-[#ffd166]' : 'text-[#1a1a1a] hover:text-[#D4AF37]'} font-semibold text-sm transition-colors`}>
                                    Requests
                                </NavLink>

                            </div>
                        )}

                        {user ? (
                            <div className="flex items-center gap-4">
                                {/* Notifications Bell */}
                                <div className="relative" ref={notificationsRef}>
                                    <button
                                        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
                                        aria-expanded={isNotificationsOpen}
                                        onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                                        className="p-2.5 bg-gray-50 rounded-full text-gray-500 hover:text-[#D4AF37] hover:bg-[#D4AF37]/5 transition-all relative group"
                                    >
                                        <Bell size={20} />
                                        {unreadCount > 0 && (
                                            <span className="absolute top-0 right-0 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white ring-1 ring-red-500/20">
                                                {unreadCount}
                                            </span>
                                        )}
                                    </button>

                                    {isNotificationsOpen && (
                                        <div className="absolute right-[-24px] md:right-0 mt-3 w-[calc(100vw-32px)] sm:w-80 md:w-96 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-[60] animate-in fade-in zoom-in-95 duration-200 origin-top-right">
                                            <div className="p-5 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                                                <h3 className="font-semibold text-gray-900">Notifications</h3>
                                                {unreadCount > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={markAllAsRead}
                                                        disabled={notificationsBusy}
                                                        className="text-[11px] font-semibold text-[#D4AF37] hover:text-black px-2.5 py-1 rounded-lg hover:bg-amber-50 transition-all"
                                                    >
                                                        Mark all as read
                                                    </button>
                                                )}
                                            </div>
                                            <div className="max-h-[400px] overflow-y-auto">
                                                {notifications.length > 0 ? (
                                                    <div className="divide-y divide-gray-50">
                                                        {notifications.map((notif) => (
                                                            <button
                                                                key={notif._id}
                                                                type="button"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    markAsRead(notif._id);
                                                                }}
                                                                className={`w-full text-left p-4 hover:bg-gray-50 transition-colors cursor-pointer flex gap-4 ${!notif.isRead ? 'bg-[#D4AF37]/5' : ''}`}
                                                            >
                                                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${notif.type.includes('confirmed') ? 'bg-emerald-50 text-emerald-600' :
                                                                        notif.type.includes('rejected') ? 'bg-red-50 text-red-600' :
                                                                            'bg-amber-50 text-[#D4AF37]'
                                                                    }`}>
                                                                    <Clock size={18} />
                                                                </div>
                                                                <div className="flex-1">
                                                                    <p className={`text-sm ${!notif.isRead ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
                                                                        {notif.title}
                                                                    </p>
                                                                    <p className="text-xs text-gray-500 line-clamp-2 mt-0.5 leading-relaxed">{notif.message}</p>
                                                                    <p className="text-[10px] text-gray-400 mt-2 font-medium">
                                                                        {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(notif.createdAt).toLocaleDateString()}
                                                                    </p>
                                                                </div>
                                                                {!notif.isRead && <div className="w-2 h-2 rounded-full bg-[#D4AF37] mt-2 shrink-0"></div>}
                                                            </button>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div className="p-10 text-center text-gray-400">
                                                        <Bell className="mx-auto mb-3 opacity-20" size={32} />
                                                        <p className="text-sm font-medium">Your notification center is empty</p>
                                                    </div>
                                                )}
                                            </div>
                                            {notifications.length > 0 && (
                                                <div className="p-3 bg-gray-50/50 border-t border-gray-50 text-center">
                                                    <button className="text-xs font-semibold text-stone-500 hover:text-stone-900 px-3 py-1.5 rounded-lg hover:bg-stone-100 transition-all">
                                                        View all activity
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="relative ml-2" ref={menuRef}>
                                    <button
                                        aria-label="Open account menu"
                                        aria-expanded={isMenuOpen}
                                        onClick={() => setIsMenuOpen(!isMenuOpen)}
                                        className="flex items-center gap-3 p-1.5 pr-4 bg-gray-50 hover:bg-gray-100 rounded-full transition-all group"
                                    >
                                        <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-[#1a1a1a] flex items-center justify-center text-white font-bold text-sm md:text-base border-2 border-[#D4AF37]/30 group-hover:border-[#D4AF37] transition-all">
                                            {user.fullName?.charAt(0).toUpperCase()}
                                        </div>
                                        <div className="hidden lg:block text-left">
                                            <p className="text-xs font-bold text-gray-900 leading-none mb-1 capitalize truncate max-w-[100px]">
                                                {user.fullName?.split(' ')[0] || "User"}
                                            </p>
                                            <p className="text-[10px] font-bold text-[#D4AF37] leading-none mt-1">
                                                {user.role?.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                                            </p>
                                        </div>
                                        <ChevronDown size={16} className={`text-gray-400 transition-transform duration-300 ${isMenuOpen ? "rotate-180" : ""}`} />
                                    </button>

                                    {isMenuOpen && (
                                        <div className="absolute right-0 mt-3 w-56 bg-white rounded-xl shadow-xl border border-gray-100 py-2 animate-in fade-in zoom-in-95 duration-200 origin-top-right">
                                            <div className="px-4 py-3 border-b border-gray-50 mb-1">
                                                <p className="text-xs text-gray-400 font-bold">Account</p>
                                                <p className="text-sm font-bold text-gray-800 truncate">{user.fullName}</p>
                                            </div>

                                            <NavLink
                                                to="/profile"
                                                className="flex items-center gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                onClick={() => setIsMenuOpen(false)}
                                            >
                                                <User size={18} />
                                                Profile
                                            </NavLink>

                                            {user?.role === "customer" && (
                                                <>
                                                    <NavLink
                                                        to="/bookings"
                                                        className="flex items-center gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                        onClick={() => setIsMenuOpen(false)}
                                                    >
                                                        <Calendar size={18} />
                                                        Booking Details
                                                    </NavLink>

                                                    <NavLink
                                                        to="/favorites"
                                                        className="flex items-center gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                        onClick={() => setIsMenuOpen(false)}
                                                    >
                                                        <Heart size={18} />
                                                        My Favorites
                                                    </NavLink>
                                                </>
                                            )}

                                            <NavLink
                                                to="/profile"
                                                className="flex items-center gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                onClick={() => setIsMenuOpen(false)}
                                            >
                                                <Settings size={18} />
                                                Settings
                                            </NavLink>

                                            {(user?.role === "salonOwner" || user?.role === "super_admin") && (
                                                <>
                                                    <button
                                                        onClick={() => {
                                                            setIsMenuOpen(false);
                                                            const token = localStorage.getItem('authToken');
                                                            window.open(`${import.meta.env.VITE_ADMIN_URL}?token=${token}`, '_blank');
                                                        }}
                                                        className="w-[calc(100%-12px)] flex items-center justify-start gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                    >
                                                        <LayoutDashboard size={18} />
                                                        Salon Manager
                                                    </button>
                                                    <NavLink
                                                        to="/salon/manage"
                                                        className="w-[calc(100%-12px)] flex items-center justify-start gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                                        onClick={() => setIsMenuOpen(false)}
                                                    >
                                                        <Scissors size={18} />
                                                        Edit Salon
                                                    </NavLink>
                                                </>
                                            )}

                                            <div className="h-px bg-gray-100 my-1 mx-2"></div>

                                            <button
                                                onClick={() => {
                                                    setIsMenuOpen(false);
                                                    logout();
                                                }}
                                                className="w-[calc(100%-12px)] flex items-center gap-3 mx-1.5 px-3.5 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-all"
                                            >
                                                <LogOut size={18} />
                                                Logout
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center gap-4 ml-2">
                                <NavLink to="/login" className={`${isTransparent ? (isDark ? 'text-white hover:text-white/80' : 'text-gray-800 hover:text-black') : 'text-gray-800 hover:text-[#e65c00]'} font-bold text-sm transition-colors duration-1000`}>
                                    Login
                                </NavLink>
                                <NavLink to="/signup" className={`${isTransparent ? (isDark ? 'bg-white text-black hover:bg-gray-100' : 'bg-gray-900 text-white hover:bg-black') : 'bg-[#1a1a1a] text-white hover:bg-black'} px-6 py-2.5 rounded-xl font-bold text-sm transition-colors duration-1000 shadow-md`}>
                                    Sign up
                                </NavLink>
                            </div>
                        )}
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="md:hidden flex items-center gap-3">
                        {user && (
                            <div className="relative" ref={notificationsRef}>
                                <button
                                    aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
                                    aria-expanded={isNotificationsOpen}
                                    onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                                    className={`p-1.5 ${isTransparent ? 'text-white/80 hover:text-white' : 'text-gray-500 hover:text-[#D4AF37]'} transition-all relative`}
                                >
                                    <Bell size={22} />
                                    {unreadCount > 0 && (
                                        <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-red-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center border-2 border-white ring-1 ring-red-500/20">
                                            {unreadCount}
                                        </span>
                                    )}
                                </button>
                                
                                {isNotificationsOpen && (
                                    <div className="fixed inset-x-4 top-20 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-[130] animate-in fade-in slide-in-from-top-2 duration-200">
                                        <div className="p-4 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                                            <h3 className="font-semibold text-gray-900 text-sm">Notifications</h3>
                                            {unreadCount > 0 && (
                                                <button onClick={markAllAsRead} disabled={notificationsBusy} className="text-[11px] font-semibold text-[#D4AF37] px-2 py-0.5 rounded-lg hover:bg-amber-50 disabled:opacity-50 transition-all">
                                                    Mark all as read
                                                </button>
                                            )}
                                        </div>
                                        <div className="max-h-[350px] overflow-y-auto">
                                            {notifications.length > 0 ? (
                                                <div className="divide-y divide-gray-50">
                                                    {notifications.map((notif) => (
                                                        <button
                                                            key={notif._id}
                                                            type="button"
                                                            onClick={() => {
                                                                markAsRead(notif._id);
                                                                setIsNotificationsOpen(false);
                                                            }}
                                                            className={`w-full text-left p-4 active:bg-gray-50 transition-colors flex gap-3 ${!notif.isRead ? 'bg-[#D4AF37]/5' : ''}`}
                                                        >
                                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${notif.type.includes('confirmed') ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-50 text-gray-500'}`}>
                                                                <Clock size={16} />
                                                            </div>
                                                            <div className="flex-1">
                                                                <p className={`text-xs ${!notif.isRead ? 'font-bold text-gray-900' : 'text-gray-600'}`}>{notif.title}</p>
                                                                <p className="text-[10px] text-gray-500 line-clamp-2 mt-0.5">{notif.message}</p>
                                                            </div>
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="py-10 text-center text-gray-400">
                                                    <p className="text-xs font-medium">No notifications yet</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        {user && (
                            <NavLink to="/profile" aria-label="Open profile" className="w-8 h-8 rounded-full bg-[#1a1a1a] flex items-center justify-center text-white font-bold text-xs border border-[#D4AF37]/30">
                                {user.fullName?.charAt(0).toUpperCase()}
                            </NavLink>
                        )}
                        <button
                            aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                            aria-expanded={isMobileMenuOpen}
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                            className={`${isTransparent ? 'text-white' : 'text-gray-900'} focus:outline-none p-1 transition-colors`}
                        >
                            {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
                        </button>
                    </div>
                </div>
            </nav>

            {user?.role === 'customer' && !location.pathname.startsWith('/booking/') && (
                <nav aria-label="Primary" className="mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-[90] grid-cols-4 border-t border-stone-200/80 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(28,25,23,0.08)] backdrop-blur-xl">
                    {[
                        { to: '/home', label: 'Explore', icon: Search },
                        { to: '/bookings', label: 'Bookings', icon: Calendar },
                        { to: '/favorites', label: 'Saved', icon: Heart },
                        { to: '/profile', label: 'Profile', icon: User },
                    ].map(({ to, label, icon: Icon }) => (
                        <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition-colors ${isActive ? 'text-[#8a6500]' : 'text-stone-500'}`}>
                            <Icon size={19} strokeWidth={2.2} />
                            <span>{label}</span>
                        </NavLink>
                    ))}
                </nav>
            )}

            {/* Mobile Menu Sidebar & Backdrop - OUTSIDE the <nav> element to fix stacking context issues */}
            <div
                className={`fixed inset-0 bg-black/40 backdrop-blur-xl z-[110] transition-opacity duration-500 md:hidden ${isMobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                    }`}
                onClick={() => setIsMobileMenuOpen(false)}
            />

            <div className={`fixed inset-y-0 right-0 w-full sm:w-[320px] bg-white/95 backdrop-blur-2xl z-[120] shadow-[-20px_0_50px_rgba(0,0,0,0.1)] transform transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] md:hidden flex flex-col ${isMobileMenuOpen ? "translate-x-0" : "translate-x-full"
                }`}>
                {/* Sidebar Header */}
                <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white">
                    <NavLink to="/" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center gap-2 group">
                        <div className="bg-[#1a1a1a] p-1.5 rounded-full text-white shadow-sm group-hover:scale-105 transition-transform">
                            <Scissors size={16} />
                        </div>
                        <span className="text-lg font-sans font-bold tracking-tight text-gray-900">
                            Salon<span className="text-[#D4AF37]">Now</span>
                        </span>
                    </NavLink>
                    <button
                        aria-label="Close navigation menu"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Sidebar Links */}
                <div className="flex-1 overflow-y-auto py-6 px-4 space-y-2 bg-white">

                    <NavLink
                        to="/home"
                        className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                            }`}
                        onClick={() => setIsMobileMenuOpen(false)}
                    >
                        <Menu size={18} className="shrink-0" />
                        Discover
                    </NavLink>

                    {(user?.role === "salonOwner" || user?.role === "super_admin") && (
                        <>
                            {!hasSalon && (
                                    <NavLink
                                        to="/create-salon"
                                        className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                                            }`}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        <Store size={18} className="shrink-0" />
                                        Add your shop
                                    </NavLink>
                            )}
                            <NavLink
                                to="/salon/dashboard"
                                className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                                    }`}
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                <Calendar size={18} className="shrink-0" />
                                Requests
                            </NavLink>
                            <button
                                onClick={() => {
                                    setIsMobileMenuOpen(false);
                                    const token = localStorage.getItem('authToken');
                                    window.open(`${import.meta.env.VITE_ADMIN_URL}?token=${token}`, '_blank');
                                }}
                                className="w-full flex items-center justify-start gap-4 px-4 py-3.5 rounded-xl font-bold text-sm text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                            >
                                <LayoutDashboard size={18} className="shrink-0" />
                                Salon Manager
                            </button>
                            <NavLink
                                to="/salon/manage"
                                className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                                    }`}
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                <Scissors size={18} className="shrink-0" />
                                Edit Salon
                            </NavLink>
                        </>
                    )}

                    {user?.role === "customer" && (
                        <>
                            <NavLink
                                to="/bookings"
                                className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                                    }`}
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                <Clock size={18} className="shrink-0" />
                                My bookings
                            </NavLink>

                            <NavLink
                                to="/favorites"
                                className={({ isActive }) => `flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm transition-all ${isActive ? "bg-[#1a1a1a] text-white shadow-lg shadow-black/10" : "text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37]"
                                    }`}
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                <Heart size={18} className="shrink-0" />
                                My favorites
                            </NavLink>
                        </>
                    )}

                    {user ? (
                        <>
                            <NavLink
                                to="/profile"
                                className="flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm text-gray-600 hover:bg-gray-50 hover:text-[#D4AF37] transition-all"
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                <User size={18} className="shrink-0" />
                                Profile
                            </NavLink>
                            <button
                                onClick={() => {
                                    setIsMobileMenuOpen(false);
                                    logout();
                                }}
                                className="w-full flex items-center gap-4 px-4 py-3.5 rounded-xl font-bold text-sm text-red-600 hover:bg-red-50 transition-all"
                            >
                                <LogOut size={18} />
                                Logout
                            </button>
                        </>
                    ) : (
                        <div className="space-y-3 px-2 pt-2">
                            <NavLink
                                to="/login"
                                className="block w-full text-center border-2 border-gray-100 py-3.5 rounded-xl font-bold text-xs hover:border-[#1a1a1a] transition-all"
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                Login
                            </NavLink>
                            <NavLink
                                to="/signup"
                                className="block w-full text-center bg-[#1a1a1a] text-white py-3.5 rounded-xl font-bold text-xs shadow-lg shadow-black/10 active:scale-[0.98] transition-all"
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                Sign Up
                            </NavLink>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}


