import { useState, useEffect, useCallback } from "react";
import axiosInstance from "../api/axiosConfig";
import { useNotification } from "../context/NotificationContext";
import { useSocket } from "../context/SocketContext";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { SalonDashboardSkeleton } from "../components/skeletons/index.jsx";
import QueueEntryCard from "../components/QueueEntryCard";
import {
    Clock,
    User,
    CheckCircle,
    XCircle,
    Loader2,
    Scissors,
    Phone,
    Mail,
    ChevronDown,
    Plus,
    X,
    Banknote,
    CreditCard,
    Smartphone,
    Users,
    PauseCircle,
    PlayCircle,
    AlertCircle,
    KeyRound,
    MapPin,
    Calendar,
    Receipt
} from "lucide-react";

const loadRazorpay = () =>
    new Promise((resolve, reject) => {
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const existingScript = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
        if (existingScript) {
            existingScript.addEventListener("load", () => resolve(true), { once: true });
            existingScript.addEventListener("error", () => reject(new Error("Unable to load Razorpay payment gateway.")), { once: true });
            return;
        }
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => reject(new Error("Unable to load Razorpay payment gateway."));
        document.body.appendChild(script);
    });

export function SalonBookingsPage() {
    useDocumentTitle('Salon Manager', 'Real-time queue requests, appointment tracking, and checkout for salon owners.');
    const { showNotification } = useNotification();
    const socket = useSocket();

    const [bookings, setBookings] = useState([]);
    const [incomingRequests, setIncomingRequests] = useState([]);
    const [queueSummary, setQueueSummary] = useState(null);
    const [salonId, setSalonId] = useState(null);
    const [seatAvailability, setSeatAvailability] = useState(null);
    const [loading, setLoading] = useState(true);

    const [activeTab, setActiveTab] = useState("queue"); // "queue" | "requests" | "history"

    const [cardCheckInPins, setCardCheckInPins] = useState({});
    const [cardCheckInLoading, setCardCheckInLoading] = useState({});
    const [paymentBooking, setPaymentBooking] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState("cash");
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [detailsBooking, setDetailsBooking] = useState(null);

    // Extra services state
    const [extraServiceModalBooking, setExtraServiceModalBooking] = useState(null);
    const [selectedExtraServiceId, setSelectedExtraServiceId] = useState("");
    const [extraServiceLoading, setExtraServiceLoading] = useState(false);

    const [serviceOptions, setServiceOptions] = useState([]);
    const [actionLoadingId, setActionLoadingId] = useState(null);

    const getDisplayStylist = (item) => {
        const raw = item?.staff?.name || item?.staffName;
        if (!raw || typeof raw !== "string" || raw.toLowerCase().trim() === "stylist assigned" || raw.toLowerCase().trim() === "not specified") {
            return null;
        }
        return raw;
    };

    const fetchSalonAndQueue = useCallback(async () => {
        try {
            const bookingsRes = await axiosInstance.get("/bookings/salon-bookings");
            const list = bookingsRes.data.data?.bookings || bookingsRes.data.data || [];
            const bookingList = Array.isArray(list) ? list : [];
            setBookings(bookingList);

            const discoveredSalonId = bookingList.find((b) => b.salon?._id || b.salon)?.salon?._id ||
                bookingList.find((b) => b.salon?._id || b.salon)?.salon;

            if (discoveredSalonId) {
                setSalonId(discoveredSalonId);

                const [queueRes, requestsRes, servicesRes] = await Promise.all([
                    axiosInstance.get(`/queue/salon/${discoveredSalonId}`).catch(() => null),
                    axiosInstance.get(`/queue/salon/${discoveredSalonId}/requests`).catch(() => null),
                    axiosInstance.get(`/services/salon/${discoveredSalonId}`).catch(() => null),
                ]);

                if (queueRes?.data?.success) {
                    setQueueSummary(queueRes.data.data?.summary);
                }
                if (requestsRes?.data?.success) {
                    setIncomingRequests(requestsRes.data.data || []);
                }
                if (servicesRes?.data?.success) {
                    setServiceOptions(servicesRes.data.data || []);
                }
            }
        } catch (err) {
            console.error("Failed to fetch salon queue data:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSalonAndQueue();
    }, [fetchSalonAndQueue]);

    // Socket real-time synchronization
    useEffect(() => {
        if (!socket) return undefined;

        const handleRealtimeUpdate = () => {
            fetchSalonAndQueue();
        };
        const handleSeatStatus = (status) => {
            if (!salonId || String(status?.salonId) === String(salonId)) setSeatAvailability(status);
        };
        if (salonId) socket.emit("joinSalon", salonId);
        socket.on("seatStatusUpdated", handleSeatStatus);

        socket.on("queue:request_created", (data) => {
            showNotification(`New queue request from ${data.customerName || "a customer"}!`, "info");
            fetchSalonAndQueue();
        });

        socket.on("queue:request_accepted", handleRealtimeUpdate);
        socket.on("queue:request_rejected", handleRealtimeUpdate);
        socket.on("queue:service_started", handleRealtimeUpdate);
        socket.on("queue:service_completed", handleRealtimeUpdate);
        socket.on("queue:customer_cancelled", handleRealtimeUpdate);
        socket.on("queue:grace_expired", handleRealtimeUpdate);

        return () => {
            socket.off("queue:request_created");
            socket.off("queue:request_accepted");
            socket.off("queue:request_rejected");
            socket.off("queue:service_started");
            socket.off("queue:service_completed");
            socket.off("queue:customer_cancelled");
            socket.off("queue:grace_expired");
            socket.off("seatStatusUpdated", handleSeatStatus);
            if (salonId) socket.emit("leaveSalon", salonId);
        };
    }, [socket, fetchSalonAndQueue, showNotification, salonId]);

    // Pause / Resume Queue
    const handleTogglePause = async () => {
        if (!salonId) return;
        const willPause = !queueSummary?.isPaused;
        try {
            await axiosInstance.patch(`/queue/salon/${salonId}/settings`, {
                isPaused: willPause,
            });
            showNotification(willPause ? "Line paused for walk-ins" : "Line resumed and accepting customers", "info");
            await fetchSalonAndQueue();
        } catch (err) {
            showNotification(err.response?.data?.message || "Failed to toggle queue pause", "error");
        }
    };

    // Accept incoming request
    const handleAcceptRequest = async (bookingId) => {
        setActionLoadingId(bookingId);
        try {
            const res = await axiosInstance.post(`/queue/${bookingId}/accept`);
            if (res.data?.success) {
                showNotification("Customer accepted into the queue!", "success");
                await fetchSalonAndQueue();
            }
        } catch (err) {
            showNotification(err.response?.data?.message || "Failed to accept request", "error");
        } finally {
            setActionLoadingId(null);
        }
    };

    // Reject incoming request
    const handleRejectRequest = async (bookingId) => {
        setActionLoadingId(bookingId);
        try {
            const res = await axiosInstance.post(`/queue/${bookingId}/reject`, {
                reason: "The salon is currently full.",
            });
            if (res.data?.success) {
                showNotification("Request declined.", "info");
                await fetchSalonAndQueue();
            }
        } catch (err) {
            showNotification(err.response?.data?.message || "Failed to decline request", "error");
        } finally {
            setActionLoadingId(null);
        }
    };

    // Start service with 4-digit PIN verification
    const handleStartService = async (e, booking) => {
        e.preventDefault();
        const pin = (cardCheckInPins[booking._id] || "").trim();
        if (!pin || pin.length !== 4) {
            showNotification("Enter customer's 4-digit booking code", "error");
            return;
        }

        setCardCheckInLoading((prev) => ({ ...prev, [booking._id]: true }));
        try {
            const res = await axiosInstance.post(`/queue/${booking._id}/start`, { pin });
            if (res.data?.success) {
                showNotification("PIN verified! Service started.", "success");
                setCardCheckInPins((prev) => ({ ...prev, [booking._id]: "" }));
                await fetchSalonAndQueue();
            }
        } catch (err) {
            showNotification(err.response?.data?.message || "Invalid PIN", "error");
        } finally {
            setCardCheckInLoading((prev) => ({ ...prev, [booking._id]: false }));
        }
    };

    // Complete Service and record payment (Razorpay for UPI, Direct for Cash)
    const handleCompleteService = async () => {
        if (!paymentBooking) return;
        setPaymentLoading(true);

        try {
            if (paymentMethod === "upi" || paymentMethod === "card") {
                // Step 1: Create server-priced Razorpay order
                const orderRes = await axiosInstance.post("/payments/create-order", {
                    bookingId: paymentBooking._id,
                });
                const orderData = orderRes.data?.data;
                if (!orderData?.orderId) {
                    throw new Error("Unable to create online payment order.");
                }

                // Step 2: Dynamically load Razorpay SDK
                await loadRazorpay();

                // Step 3: Open Razorpay checkout interface
                await new Promise((resolve, reject) => {
                    const rzp = new window.Razorpay({
                        key: orderData.keyId,
                        amount: Math.round(Number(orderData.amount) * 100),
                        currency: orderData.currency || "INR",
                        name: "SalonNow",
                        description: `Payment for #${paymentBooking._id.slice(-6)}`,
                        order_id: orderData.orderId,
                        prefill: {
                            name: paymentBooking.customer?.fullName || paymentBooking.guestName || "Customer",
                            email: paymentBooking.customer?.email || "",
                            contact: paymentBooking.customer?.phonenumber || "",
                        },
                        theme: { color: "#D9AD2B" },
                        handler: async (response) => {
                            try {
                                // Step 4: Verify signature
                                await axiosInstance.post("/payments/verify", {
                                    bookingId: paymentBooking._id,
                                    razorpayOrderId: response.razorpay_order_id,
                                    razorpayPaymentId: response.razorpay_payment_id,
                                    razorpaySignature: response.razorpay_signature,
                                });

                                // Step 5: Mark complete
                                await axiosInstance.post(`/queue/${paymentBooking._id}/complete`, {
                                    paymentMethod,
                                    razorpayPaymentId: response.razorpay_payment_id,
                                    });

                                showNotification("UPI Payment verified & service completed!", "success");
                                resolve();
                            } catch (vErr) {
                                reject(vErr);
                            }
                        },
                        modal: {
                            ondismiss: () => {
                                reject(new Error("Payment was cancelled or closed."));
                            },
                        },
                    });

                    rzp.on("payment.failed", (pErr) => {
                        reject(new Error(pErr.error?.description || "Payment failed"));
                    });

                    rzp.open();
                });

                setPaymentBooking(null);
                await fetchSalonAndQueue();
            } else {
                // Cash settlement
                const res = await axiosInstance.post(`/queue/${paymentBooking._id}/complete`, { paymentMethod: "cash" });
                if (res.data?.success) {
                    showNotification("Cash payment recorded & service completed!", "success");
                    setPaymentBooking(null);
                    await fetchSalonAndQueue();
                }
            }
        } catch (err) {
            showNotification(err.response?.data?.message || err.message || "Failed to complete service", "error");
        } finally {
            setPaymentLoading(false);
        }
    };

    // Direct completion without Razorpay (fallback for physical standee QR)
    const handleDirectComplete = async () => {
        if (!paymentBooking) return;
        setPaymentLoading(true);
        try {
            const res = await axiosInstance.post(`/queue/${paymentBooking._id}/complete`, { paymentMethod });
            if (res.data?.success) {
                showNotification(`Payment recorded via ${paymentMethod.toUpperCase()}! Visit completed.`, "success");
                setPaymentBooking(null);
                await fetchSalonAndQueue();
            }
        } catch (err) {
            showNotification(err.response?.data?.message || "Failed to record payment", "error");
        } finally {
            setPaymentLoading(false);
        }
    };

    // Add extra service to booking
    const handleAddExtraServiceSubmit = async () => {
        if (!extraServiceModalBooking || !selectedExtraServiceId) return;
        setExtraServiceLoading(true);
        try {
            const res = await axiosInstance.patch(`/bookings/${extraServiceModalBooking._id}/services`, {
                serviceId: selectedExtraServiceId,
            });
            if (res.data?.success) {
                showNotification("Service added successfully and price updated!", "success");
                setExtraServiceModalBooking(null);
                setSelectedExtraServiceId("");
                await fetchSalonAndQueue();
            }
        } catch (err) {
            showNotification(err.response?.data?.message || "Failed to add service", "error");
        } finally {
            setExtraServiceLoading(false);
        }
    };

    // Filter active queue entries vs history
    const activeQueueList = bookings.filter((b) =>
        ["waiting", "accepted", "arrived", "ready_to_start", "in_progress"].includes(b.status)
    ).sort((a, b) => {
        if (a.status === "in_progress" && b.status !== "in_progress") return -1;
        if (b.status === "in_progress" && a.status !== "in_progress") return 1;
        return (a.queuePosition || 99) - (b.queuePosition || 99);
    });

    const historicalList = bookings.filter((b) =>
        ["completed", "cancelled", "rejected", "expired"].includes(b.status)
    );

    if (loading) {
        return <SalonDashboardSkeleton />;
    }

    return (
        <div className="owner-queue-page min-h-screen bg-[#F8F9FC] pt-3 md:pt-5 pb-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
            <div className="space-y-6">

                {/* HEADER & QUEUE STATUS BAR */}
                <div className="owner-queue-header bg-white rounded-[18px] p-6 md:p-8 border border-[#E5E7EB] flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                                Live Shop Status & Line Manager
                            </h1>
                            <span className={`inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-1.5 rounded-full border shadow-soft-xs ${
                                queueSummary?.isPaused
                                    ? "bg-amber-50 text-amber-800 border-amber-200/80"
                                    : "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                            }`}>
                                <span className={`w-2 h-2 rounded-full ${queueSummary?.isPaused ? "bg-amber-500" : "bg-emerald-500 animate-pulse"}`} />
                                <span>{queueSummary?.isPaused ? "Line Paused" : "Active & Accepting"}</span>
                            </span>
                        </div>
                        <p className="text-xs text-stone-500 font-medium mt-1.5 leading-relaxed">
                            Manage live visitor check-ins, active appointments, and status
                        </p>
                    </div>

                    <div className="flex items-center gap-3 flex-nowrap">
                        {/* Queue Stats Chip */}
                        <div className="flex items-center gap-2.5 bg-white border border-[#E5E7EB] px-3.5 py-2 rounded-[14px] shrink-0">
                            <Users size={16} className="text-[#D9AD2B] shrink-0" />
                            <div className="text-left">
                                <p className="text-[10px] font-semibold text-gray-500 leading-none whitespace-nowrap">Seats Available</p>
                                <p className="text-sm font-bold text-emerald-700 mt-0.5 whitespace-nowrap">
                                    {(seatAvailability?.availableSeats ?? Math.max(0, (queueSummary?.totalSeats || 0) - (queueSummary?.totalActive || 0)))} / {seatAvailability?.totalSeats || queueSummary?.totalSeats || queueSummary?.maxCapacity || 6} free
                                </p>
                            </div>
                        </div>

                        {/* Pause / Resume Button */}
                        <button
                            onClick={handleTogglePause}
                            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ease-out hover:scale-[1.02] active:scale-[0.98] shrink-0 ${
                                queueSummary?.isPaused
                                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    : "bg-amber-100 hover:bg-amber-200 text-amber-900"
                            }`}
                        >
                            {queueSummary?.isPaused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                            <span className="whitespace-nowrap">{queueSummary?.isPaused ? "Resume Line" : "Pause Line"}</span>
                        </button>
                    </div>
                </div>

                {/* TABS NAVIGATION */}
                <div className="owner-queue-tabs flex items-center gap-3 border-b border-stone-200/50 pb-2.5">
                    <button
                        onClick={() => setActiveTab("queue")}
                        className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.98] flex items-center gap-2 ${
                            activeTab === "queue"
                                ? "bg-[#111B32] text-white shadow-md"
                                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                        }`}
                    >
                        <Users size={16} />
                        <span>Current Line ({activeQueueList.length})</span>
                    </button>

                    <button
                        onClick={() => setActiveTab("requests")}
                        className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.98] flex items-center gap-2 relative ${
                            activeTab === "requests"
                                ? "bg-[#111B32] text-white shadow-md"
                                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                        }`}
                    >
                        <Clock size={16} />
                        <span>Pending Requests ({incomingRequests.length})</span>
                        {incomingRequests.length > 0 && (
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping absolute top-1 right-1"></span>
                        )}
                    </button>

                    <button
                        onClick={() => setActiveTab("history")}
                        className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 ease-out hover:scale-[1.01] active:scale-[0.98] flex items-center gap-2 ${
                            activeTab === "history"
                                ? "bg-[#111B32] text-white shadow-md"
                                : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                        }`}
                    >
                        <CheckCircle size={16} />
                        <span>Completed & History ({historicalList.length})</span>
                    </button>
                </div>

                {/* ─────────────────────────────────────────────────────────────────── */}
                {/* TAB 1: ACTIVE QUEUE */}
                {/* ─────────────────────────────────────────────────────────────────── */}
                {activeTab === "queue" && (
                    <div className="space-y-4">
                        {activeQueueList.length === 0 ? (
                            <div className="bg-white rounded-[18px] py-10 md:py-12 px-6 text-center border border-[#E5E7EB]">
                                <Users size={32} className="text-gray-300 mx-auto mb-3" />
                                <h3 className="text-lg font-sans font-semibold text-gray-900">The Line is Currently Empty</h3>
                                <p className="text-xs text-gray-400 mt-1 leading-relaxed">New customers requesting service will appear here once accepted.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                {activeQueueList.map((booking) => (
                                    <QueueEntryCard
                                        key={booking._id}
                                        booking={booking}
                                        stylistName={getDisplayStylist(booking)}
                                        pinValue={cardCheckInPins[booking._id] || ""}
                                        onPinChange={(id, val) =>
                                            setCardCheckInPins((prev) => ({
                                                ...prev,
                                                [id]: val,
                                            }))
                                        }
                                        onStartService={(e, b) => handleStartService(e, b)}
                                        isStarting={cardCheckInLoading[booking._id]}
                                        onCompleteService={(b) => setPaymentBooking(b)}
                                        onAddService={(b) => {
                                            setExtraServiceModalBooking(b);
                                            setSelectedExtraServiceId("");
                                        }}
                                        onViewDetails={(b) => setDetailsBooking(b)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ─────────────────────────────────────────────────────────────────── */}
                {/* TAB 2: INCOMING QUEUE REQUESTS */}
                {/* ─────────────────────────────────────────────────────────────────── */}
                {activeTab === "requests" && (
                    <div className="space-y-4">
                        {incomingRequests.length === 0 ? (
                            <div className="bg-white rounded-[18px] py-10 md:py-12 px-6 text-center border border-[#E5E7EB]">
                                <Clock size={32} className="text-gray-300 mx-auto mb-3" />
                                <h3 className="text-lg font-sans font-semibold text-gray-900">No Pending Requests</h3>
                                <p className="text-xs text-gray-400 mt-1 leading-relaxed">When customers request queue entry, they will appear here for review.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                {incomingRequests.map((req) => (
                                    <div
                                        key={req._id}
                                        className="bg-white rounded-[16px] lg:rounded-[18px] p-4 sm:p-5 border border-[#E5E7EB] hover:border-[#D1D5DB] transition-colors duration-150 flex flex-col gap-3"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 flex flex-col items-center justify-center shrink-0">
                                                        <Clock size={17} />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <h3 className="text-[15px] font-semibold text-[#0F172A] truncate">
                                                            {req.customer?.fullName || req.guestName || "Customer"}
                                                        </h3>
                                                        {getDisplayStylist(req) && (
                                                            <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                                                                Stylist: <span className="font-medium text-gray-700">{getDisplayStylist(req)}</span>
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                                    <span>Pending</span>
                                                </span>
                                            </div>

                                            <div className="mt-2.5 pt-2.5 border-t border-[#F3F4F6] flex items-center gap-3 text-xs text-gray-600">
                                                <div className="flex items-center gap-1.5">
                                                    <Clock size={12} className="text-gray-400 shrink-0" />
                                                    <span className="text-[12px] text-gray-700">{req.durationMinutes || 30} mins</span>
                                                </div>
                                                <span className="text-gray-300">·</span>
                                                <div className="flex items-center gap-1">
                                                    <span className="text-[11px] font-medium text-gray-400">Total</span>
                                                    <span className="text-sm font-bold text-[#0F172A]">₹{req.totalAmount}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="pt-2.5 border-t border-[#F3F4F6] min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {req.services?.map((s, i) => (
                                                    <span key={i} className="inline-flex items-center bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1 text-xs font-medium text-gray-700">
                                                        {s.name || "Service"}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="pt-2.5 border-t border-[#E5E7EB] shrink-0">
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <button
                                                    type="button"
                                                    disabled={actionLoadingId === req._id}
                                                    onClick={() => handleRejectRequest(req._id)}
                                                    className="h-10 min-h-[40px] px-3.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                                                >
                                                    <span>Decline</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={actionLoadingId === req._id}
                                                    onClick={() => handleAcceptRequest(req._id)}
                                                    className="h-10 min-h-[40px] px-4 rounded-xl bg-[#D9AD2B] hover:bg-[#B99422] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                                                >
                                                    {actionLoadingId === req._id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                                                    <span>Accept</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ─────────────────────────────────────────────────────────────────── */}
                {/* TAB 3: COMPLETED & HISTORY */}
                {/* ─────────────────────────────────────────────────────────────────── */}
                {activeTab === "history" && (
                    <div className="space-y-4">
                        {historicalList.length === 0 ? (
                            <div className="bg-white rounded-[18px] py-10 md:py-12 px-6 text-center border border-[#E5E7EB]">
                                <CheckCircle size={32} className="text-gray-300 mx-auto mb-3" />
                                <h3 className="text-lg font-sans font-semibold text-gray-900">No Historical Records</h3>
                                <p className="text-xs text-gray-400 mt-1 leading-relaxed">Completed appointments will be archived here.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                {historicalList.map((b) => (
                                    <QueueEntryCard
                                        key={b._id}
                                        booking={b}
                                        isHistory={true}
                                        stylistName={getDisplayStylist(b)}
                                        onViewDetails={(b) => setDetailsBooking(b)}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

            </div>

            {/* BOOKING DETAILS INSPECTION MODAL */}
            {detailsBooking && (
                <div
                    className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4 md:p-6 overflow-y-auto"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setDetailsBooking(null);
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-details-heading"
                        className="bg-white rounded-[18px] sm:rounded-[20px] max-w-[620px] w-full p-4 sm:p-6 md:p-7 border border-[#E5E7EB] shadow-2xl animate-in fade-in zoom-in-95 my-auto max-h-[92vh] flex flex-col overflow-hidden"
                    >
                        {/* Modal header */}
                        <div className="flex items-center justify-between pb-3.5 sm:pb-4 border-b border-[#E5E7EB] gap-3 shrink-0">
                            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                                {/* Queue badge in sentence case (Line #1) with dark navy background */}
                                <div className="px-3 py-1.5 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                                    <span className="text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">
                                        Line #{detailsBooking.queuePosition || 1}
                                    </span>
                                </div>

                                <div className="min-w-0 flex-1">
                                    <h3 id="booking-details-heading" className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                                        {detailsBooking.customer?.fullName || detailsBooking.guestName || "Customer details"}
                                    </h3>
                                    <p className="text-[11px] sm:text-xs text-gray-400 font-mono mt-0.5 truncate">
                                        ID: {detailsBooking._id}
                                    </p>
                                </div>
                            </div>

                            {/* Close button */}
                            <button
                                type="button"
                                onClick={() => setDetailsBooking(null)}
                                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
                                aria-label="Close details modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal body (scrollable) */}
                        <div className="py-4 space-y-4 overflow-y-auto flex-1 pr-1 -mr-1">
                            {/* Customer information (one row / two columns) */}
                            <div className="grid grid-cols-2 gap-3 sm:gap-4 p-3.5 sm:p-4 bg-[#F9FAFB] rounded-[16px] border border-[#E5E7EB] items-start">
                                <div className="min-w-0">
                                    <p className="text-xs text-gray-500 font-normal leading-snug">Phone number</p>
                                    <p className="text-sm font-semibold text-[#0F172A] mt-1 truncate font-mono">
                                        {detailsBooking.customer?.phonenumber || detailsBooking.phone || "Not provided"}
                                    </p>
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs text-gray-500 font-normal leading-snug">Booking status</p>
                                    <div className="mt-1">
                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                            detailsBooking.status === "waiting" || detailsBooking.status === "accepted"
                                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                                : detailsBooking.status === "arrived" || detailsBooking.status === "ready_to_start"
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                : detailsBooking.status === "in_progress"
                                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                                : detailsBooking.status === "completed"
                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                : "bg-gray-100 text-gray-700 border-gray-200"
                                        }`}>
                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                detailsBooking.status === "in_progress" || detailsBooking.status === "arrived" || detailsBooking.status === "ready_to_start"
                                                    ? "bg-current animate-pulse"
                                                    : "bg-current"
                                            }`} />
                                            <span>
                                                {detailsBooking.status === "waiting" || detailsBooking.status === "accepted"
                                                    ? "On the way"
                                                    : detailsBooking.status === "arrived" || detailsBooking.status === "ready_to_start"
                                                    ? "Arrived & waiting"
                                                    : detailsBooking.status === "in_progress"
                                                    ? "In service"
                                                    : detailsBooking.status === "completed"
                                                    ? "Completed"
                                                    : detailsBooking.status === "cancelled"
                                                    ? "Cancelled"
                                                    : detailsBooking.status === "rejected"
                                                    ? "Declined"
                                                    : detailsBooking.status
                                                    ? detailsBooking.status.replace(/_/g, " ").charAt(0).toUpperCase() + detailsBooking.status.replace(/_/g, " ").slice(1).toLowerCase()
                                                    : "Waiting"}
                                            </span>
                                        </span>
                                    </div>
                                </div>
                                {getDisplayStylist(detailsBooking) && (
                                    <div className="col-span-2 pt-2.5 border-t border-[#EEF0F2] min-w-0">
                                        <p className="text-xs text-gray-500 font-normal leading-snug">Assigned stylist</p>
                                        <p className="text-sm font-semibold text-[#0F172A] mt-0.5 truncate">
                                            {getDisplayStylist(detailsBooking)}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Booked services (sentence case heading: Booked services) */}
                            <div className="space-y-2">
                                <h4 className="text-xs sm:text-sm font-semibold text-[#0F172A]">Booked services</h4>
                                <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                                    {(detailsBooking.snapshotServices?.length > 0
                                        ? detailsBooking.snapshotServices
                                        : detailsBooking.services?.length > 0
                                        ? detailsBooking.services
                                        : (detailsBooking.serviceNames || []).map((name) => ({ name }))
                                    ).map((s, idx) => (
                                        <div
                                            key={idx}
                                            className="flex items-center justify-between py-2.5 sm:py-3 px-3.5 sm:px-4 bg-white rounded-[12px] border border-[#E5E7EB] text-xs sm:text-sm hover:border-[#D1D5DB] transition-colors min-h-[44px]"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0 pr-3">
                                                <span className="w-1.5 h-1.5 rounded-full bg-[#D9AD2B] shrink-0" />
                                                <span className="font-medium text-[#0F172A] truncate">
                                                    {s.name || s}
                                                </span>
                                            </div>
                                            <span className="font-bold text-[#0F172A] shrink-0 font-sans">
                                                {s.price !== undefined && s.price !== null && s.price !== "" ? `₹${s.price}` : "—"}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Booking summary (sentence case labels: Estimated wait, Total amount) */}
                            <div className="p-4 sm:p-5 bg-[#FDFBF7] rounded-[16px] border border-[#F1E8D2] space-y-2.5 text-xs sm:text-sm">
                                <div className="flex justify-between items-center text-gray-600">
                                    <span className="font-normal text-gray-500">Estimated wait</span>
                                    <span className="font-medium text-[#0F172A]">
                                        ~{detailsBooking.estimatedWaitMin ?? 0} mins
                                    </span>
                                </div>
                                <div className="pt-3 border-t border-[#E8E1CD] flex justify-between items-center">
                                    <span className="font-semibold text-gray-900 text-sm sm:text-base">Total amount</span>
                                    <span className="text-xl sm:text-2xl font-extrabold text-[#D9AD2B] tracking-tight">
                                        ₹{detailsBooking.totalAmount ?? 0}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Modal footer */}
                        <div className="pt-3.5 sm:pt-4 border-t border-[#E5E7EB] flex items-center justify-end shrink-0">
                            <button
                                type="button"
                                onClick={() => setDetailsBooking(null)}
                                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-[0.99] text-gray-700 text-xs sm:text-sm font-semibold transition-all text-center"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* PAYMENT & SETTLEMENT MODAL */}
            {paymentBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-md p-4">
                    <div className="bg-white rounded-[18px] max-w-md w-full p-6 md:p-8 border border-[#E5E7EB] animate-in fade-in zoom-in-95">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <h3 className="text-xl font-sans font-bold text-gray-900">Complete Visit & Collect Payment</h3>
                                <p className="text-xs text-gray-500 mt-1">Choose payment method to complete the visit</p>
                            </div>
                            <button onClick={() => setPaymentBooking(null)} className="p-1 rounded-full text-gray-400 hover:text-black">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="mb-6 p-4 bg-white rounded-[14px] border border-[#E5E7EB] flex justify-between items-center">
                            <div>
                                <span className="text-xs text-gray-500 block">Customer</span>
                                <span className="text-sm font-bold text-gray-900">{paymentBooking.customer?.fullName || paymentBooking.guestName || "Customer"}</span>
                            </div>
                            <div className="text-right">
                                <span className="text-xs text-gray-500 block">Total Bill</span>
                                <span className="text-2xl font-black font-sans text-gray-900">₹{paymentBooking.totalAmount}</span>
                            </div>
                        </div>

                        <div className="space-y-2 mb-6">
                            <label className="text-xs font-bold text-gray-700">Payment Method</label>
                            <div className="grid grid-cols-2 gap-2">
                                {[
                                    { id: "upi", label: "UPI", icon: Smartphone },
                                    { id: "cash", label: "Cash", icon: Banknote },
                                ].map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setPaymentMethod(m.id)}
                                        className={`p-3 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                                            paymentMethod === m.id
                                                ? "border-[#D9AD2B] bg-[#FDFAF0] text-[#111B32] font-bold"
                                                : "border-[#E5E7EB] bg-white text-gray-500 hover:border-[#9CA3AF]"
                                        }`}
                                    >
                                        <m.icon size={18} className={paymentMethod === m.id ? "text-[#D9AD2B]" : "text-gray-400"} />
                                        <span className="text-xs leading-tight">{m.label}</span>
                                    </button>
                                ))}
                            </div>
                            {paymentMethod === "upi" && (
                                <p className="text-[11px] text-emerald-800 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200 mt-2">
                                    Clicking Confirm will launch the <strong>Razorpay UPI interface</strong> for dynamic QR code scan or UPI apps.
                                </p>
                            )}
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => setPaymentBooking(null)}
                                    className="flex-1 py-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={paymentLoading}
                                    onClick={handleCompleteService}
                                    className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md"
                                >
                                    {paymentLoading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                                    <span>Confirm Payment</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ADD EXTRA SERVICES MODAL */}
            {extraServiceModalBooking && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-[18px] max-w-lg w-full p-6 md:p-8 border border-[#E5E7EB] animate-in fade-in zoom-in-95">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <h3 className="text-xl font-sans font-bold text-gray-900">Add Extra Service to Appointment</h3>
                                <p className="text-xs text-gray-500 mt-1">
                                    Customer: <strong>{extraServiceModalBooking.customer?.fullName || extraServiceModalBooking.guestName || "Customer"}</strong>
                                </p>
                            </div>
                            <button
                                onClick={() => setExtraServiceModalBooking(null)}
                                className="p-1 rounded-full text-gray-400 hover:text-black"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Current services on ticket */}
                        <div className="mb-4 p-3.5 bg-gray-50 rounded-xl border border-gray-100 text-xs">
                            <span className="font-semibold text-gray-500 block mb-1">Current Services Selected:</span>
                            <div className="flex flex-wrap gap-1">
                                {extraServiceModalBooking.serviceNames?.map((s, idx) => (
                                    <span key={idx} className="bg-white border border-gray-200 px-2.5 py-0.5 rounded-md font-medium text-gray-700">
                                        {s}
                                    </span>
                                ))}
                            </div>
                            <div className="mt-2 pt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900">
                                <span>Current Total:</span>
                                <span>₹{extraServiceModalBooking.totalAmount}</span>
                            </div>
                        </div>

                        {/* Salon's available services list */}
                        <div className="mb-6">
                            <label className="text-xs font-bold text-gray-700 block mb-2">
                                Choose an Available Salon Service to Add:
                            </label>
                            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                {serviceOptions.length > 0 ? (
                                    serviceOptions.map((service) => {
                                        const isSelected = selectedExtraServiceId === service._id;
                                        return (
                                            <button
                                                key={service._id}
                                                type="button"
                                                onClick={() => setSelectedExtraServiceId(service._id)}
                                                className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                                                    isSelected
                                                        ? "border-[#D9AD2B] bg-amber-50/70 text-gray-900 font-bold shadow-sm ring-1 ring-[#D9AD2B]/30"
                                                        : "border-gray-100 hover:border-gray-200 bg-white"
                                                }`}
                                            >
                                                <div>
                                                    <span className="text-sm font-semibold block">{service.name}</span>
                                                    <span className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                                                        <Clock size={10} className="text-[#D9AD2B]" />
                                                        ~{service.durationMin || service.duration || 30} mins
                                                    </span>
                                                </div>
                                                <div className="text-right flex items-center gap-2">
                                                    <span className="text-sm font-bold text-gray-900">+₹{service.price}</span>
                                                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                                        isSelected ? "bg-[#D9AD2B] border-[#D9AD2B] text-white" : "border-gray-300"
                                                    }`}>
                                                        {isSelected && <CheckCircle size={10} />}
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })
                                ) : (
                                    <p className="text-xs text-gray-400 py-4 text-center">No other services configured for this salon.</p>
                                )}
                            </div>
                        </div>

                        {/* Price increment summary */}
                        {selectedExtraServiceId && (
                            <div className="mb-6 p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-1">
                                {(() => {
                                    const selectedService = serviceOptions.find((s) => s._id === selectedExtraServiceId);
                                    const addedPrice = Number(selectedService?.price || 0);
                                    const newTotal = Number(extraServiceModalBooking.totalAmount || 0) + addedPrice;
                                    return (
                                        <div className="flex justify-between items-center text-sm font-bold text-amber-950">
                                            <span>New Total Bill:</span>
                                            <span className="text-lg font-black text-amber-900">₹{newTotal}</span>
                                        </div>
                                    );
                                })()}
                            </div>
                        )}

                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setExtraServiceModalBooking(null)}
                                className="flex-1 py-3 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!selectedExtraServiceId || extraServiceLoading}
                                onClick={handleAddExtraServiceSubmit}
                                className={`flex-1 py-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md ${
                                    selectedExtraServiceId && !extraServiceLoading
                                        ? "bg-[#D9AD2B] hover:bg-[#B99422]"
                                        : "bg-gray-300 cursor-not-allowed shadow-none"
                                }`}
                            >
                                {extraServiceLoading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                                <span>Add Service</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default SalonBookingsPage;
