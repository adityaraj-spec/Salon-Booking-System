import { useEffect, useMemo, useState, useCallback } from "react";
import { useParams, NavLink, useNavigate, useLocation } from "react-router-dom";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { BookingPageSkeleton } from "../components/skeletons/index.jsx";
import axiosInstance from "../api/axiosConfig";
import { useAuth } from "../context/AuthContext";
import { useBookingCart } from "../context/BookingCartContext";
import { useSocket } from "../context/SocketContext";
import salonPlaceholder from "../assets/salon1.jpg";
import {
    ArrowLeft,
    Clock,
    User,
    Check,
    Scissors,
    Loader2,
    Users,
    AlertCircle,
    CheckCircle2,
    XCircle,
    Hourglass,
    Sparkles,
    ShieldCheck,
    MapPin
} from "lucide-react";

export function BookingPage() {
    const { id } = useParams();
    useDocumentTitle('Reserve Appointment', 'Select services, preferred stylist, and save your spot in line with SalonNow.');
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const socket = useSocket();

    // Salon & Catalog data
    const [salon, setSalon] = useState(null);
    const [services, setServices] = useState([]);
    const [staffMembers, setStaffMembers] = useState([]);
    const [queueData, setQueueData] = useState(null);
    const [loading, setLoading] = useState(true);

    // Selections
    const [selectedServices, setSelectedServices] = useState([]);
    const [selectedStaff, setSelectedStaff] = useState(null);

    // Request lifecycle state
    const [submitting, setSubmitting] = useState(false);
    const [requestError, setRequestError] = useState("");
    const [activeBooking, setActiveBooking] = useState(null);
    const [checkingIn, setCheckingIn] = useState(false);
    const [proposedExtras, setProposedExtras] = useState(null);
    const [turnSoonAlert, setTurnSoonAlert] = useState(null);
    const [graceExpiredAlert, setGraceExpiredAlert] = useState(false);
    const [approvingExtras, setApprovingExtras] = useState(false);

    // Cart Context Integration
    const {
        items: cartItems,
        salonId: cartSalonId,
        setCartServices,
        clearCart,
    } = useBookingCart();

    const location = useLocation();
    const urlParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
    const preselectedStaffId = urlParams.get("staffId");
    const preselectedStaffName = urlParams.get("staffName");

    // Initialize selected services from cart if matching this salon
    useEffect(() => {
        if (cartSalonId === id && cartItems.length > 0 && selectedServices.length === 0) {
            setSelectedServices(cartItems);
        }
    }, [id, cartSalonId]);

    // Auto-select staff from URL query param once staff list is loaded
    useEffect(() => {
        if (!preselectedStaffId || staffMembers.length === 0 || selectedStaff) return;
        const match = staffMembers.find((s) => s._id === preselectedStaffId);
        if (match) {
            setSelectedStaff(match);
        } else if (preselectedStaffName) {
            setSelectedStaff({ _id: preselectedStaffId, name: decodeURIComponent(preselectedStaffName), role: "Stylist" });
        }
    }, [preselectedStaffId, preselectedStaffName, staffMembers, selectedStaff]);

    useEffect(() => {
        if (!authLoading && !user) {
            navigate("/login", { state: { from: `/booking/${id}` } });
        }
    }, [user, authLoading, navigate, id]);

    // Fetch Salon Details, Services, Staff, and Live Queue in parallel
    const fetchSalonData = useCallback(async () => {
        try {
            const [salonRes, servicesRes, staffRes, queueRes] = await Promise.all([
                axiosInstance.get(`/salons/${id}`),
                axiosInstance.get(`/services/salon/${id}`),
                axiosInstance.get(`/staff/salon/${id}`),
                axiosInstance.get(`/queue/salon/${id}`).catch(() => null),
            ]);

            if (salonRes.data?.success) setSalon(salonRes.data.data);
            if (servicesRes.data?.success) setServices(servicesRes.data.data || []);
            if (staffRes.data?.success) setStaffMembers(staffRes.data.data || []);
            if (queueRes?.data?.success) setQueueData(queueRes.data.data);
        } catch (err) {
            console.error("Failed to load salon queue details:", err);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        if (id) {
            setLoading(true);
            fetchSalonData();
        }
    }, [id, fetchSalonData]);

    // Periodically refresh salon queue stats
    useEffect(() => {
        if (!id) return;
        const interval = setInterval(async () => {
            try {
                const res = await axiosInstance.get(`/queue/salon/${id}`);
                if (res.data?.success) {
                    setQueueData(res.data.data);
                }
            } catch {
                // silently fail polling
            }
        }, 8000);
        return () => clearInterval(interval);
    }, [id]);

    // Real-time Socket.IO event listeners for queue lifecycle updates
    useEffect(() => {
        if (!socket) return;

        const handleRequestAccepted = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "waiting",
                    queuePosition: data.queuePosition,
                    estimatedWaitMin: data.estimatedWaitMin ?? prev.estimatedWaitMin,
                    estimatedWaitMax: data.estimatedWaitMax ?? prev.estimatedWaitMax,
                }));
            }
            fetchSalonData();
        };

        const handleRequestRejected = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "rejected",
                    rejectionReason: data.reason || "Declined by salon",
                }));
            }
            fetchSalonData();
        };

        const handleRequestExpired = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "expired",
                }));
            }
            fetchSalonData();
        };

        const handleServiceStarted = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "in_progress",
                    staffName: data.staffName || prev.staffName,
                    actualStartTime: data.actualStartTime || new Date(),
                }));
            }
            fetchSalonData();
        };

        const handleServiceCompleted = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "completed",
                    actualCompletionTime: new Date(),
                }));
            }
            fetchSalonData();
        };

        const handleQueueUpdated = (data) => {
            if (data.salonId === id) {
                fetchSalonData();
            }
        };

        if (id) {
            socket.emit("joinSalon", id);
        }
        if (activeBooking?._id) {
            socket.emit("joinQueue", activeBooking._id);
        }

        const handlePositionUpdated = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    queuePosition: data.queuePosition ?? prev.queuePosition,
                    estimatedWaitMin: data.estimatedWaitMin ?? prev.estimatedWaitMin,
                    estimatedWaitMax: data.estimatedWaitMax ?? prev.estimatedWaitMax,
                }));
            }
            fetchSalonData();
        };

        const handleYourTurnSoon = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setTurnSoonAlert(data.message || "You're next in line! Please arrive at the salon shortly.");
            }
        };

        const handleExtraServicesProposed = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setProposedExtras(data);
            }
        };

        const handleExtraServicesApproved = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setActiveBooking((prev) => ({
                    ...prev,
                    extraServices: data.approvedServices || prev.extraServices,
                    totalAmount: data.newTotal || prev.totalAmount,
                    durationMinutes: data.newDuration || prev.durationMinutes,
                }));
                setProposedExtras(null);
            }
        };

        const handleExtraServicesDeclined = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setProposedExtras(null);
            }
        };

        const handleGraceExpired = (data) => {
            if (activeBooking && (data.bookingId === activeBooking._id || data._id === activeBooking._id)) {
                setGraceExpiredAlert(true);
            }
        };

        socket.on("queue:request_accepted", handleRequestAccepted);
        socket.on("queue:request_rejected", handleRequestRejected);
        socket.on("queue:request_expired", handleRequestExpired);
        socket.on("queue:service_started", handleServiceStarted);
        socket.on("queue:service_completed", handleServiceCompleted);
        socket.on("queue:updated", handleQueueUpdated);
        socket.on("queue:position_updated", handlePositionUpdated);
        socket.on("queue:your_turn_soon", handleYourTurnSoon);
        socket.on("queue:extra_services_proposed", handleExtraServicesProposed);
        socket.on("queue:extra_services_approved", handleExtraServicesApproved);
        socket.on("queue:extra_services_declined", handleExtraServicesDeclined);
        socket.on("queue:arrival_grace_expired", handleGraceExpired);

        return () => {
            if (id) socket.emit("leaveSalon", id);
            if (activeBooking?._id) socket.emit("leaveQueue", activeBooking._id);
            socket.off("queue:request_accepted", handleRequestAccepted);
            socket.off("queue:request_rejected", handleRequestRejected);
            socket.off("queue:request_expired", handleRequestExpired);
            socket.off("queue:service_started", handleServiceStarted);
            socket.off("queue:service_completed", handleServiceCompleted);
            socket.off("queue:updated", handleQueueUpdated);
            socket.off("queue:position_updated", handlePositionUpdated);
            socket.off("queue:your_turn_soon", handleYourTurnSoon);
            socket.off("queue:extra_services_proposed", handleExtraServicesProposed);
            socket.off("queue:extra_services_approved", handleExtraServicesApproved);
            socket.off("queue:extra_services_declined", handleExtraServicesDeclined);
            socket.off("queue:arrival_grace_expired", handleGraceExpired);
        };
    }, [socket, activeBooking, id, fetchSalonData]);

    const toggleService = (service) => {
        const targetId = service._id || service.serviceId;
        const exists = selectedServices.some((s) => (s._id || s.serviceId) === targetId);
        const next = exists
            ? selectedServices.filter((s) => (s._id || s.serviceId) !== targetId)
            : [...selectedServices, service];
        setSelectedServices(next);
        setCartServices(salon || id, next);
    };

    const combinedDurationMin = useMemo(() => {
        const total = selectedServices.reduce(
            (sum, s) => sum + (Number(s.durationMin || s.duration) || 30),
            0
        );
        return total > 0 ? total : 30;
    }, [selectedServices]);

    const subtotal = useMemo(() => {
        return selectedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    }, [selectedServices]);

    // Handle Requesting Queue Position
    const handleRequestService = async () => {
        if (selectedServices.length === 0) {
            setRequestError("Please select at least one service.");
            return;
        }

        setSubmitting(true);
        setRequestError("");

        try {
            const serviceIds = selectedServices.map((s) => s._id || s.serviceId);
            const response = await axiosInstance.post("/queue/request", {
                salonId: id,
                serviceIds,
                staffId: selectedStaff?._id || undefined,
            });

            if (response.data?.success) {
                clearCart();
                setActiveBooking(response.data.data);
            } else {
                setRequestError(response.data?.message || "Unable to request queue position.");
            }
        } catch (err) {
            const msg = err.response?.data?.message || err.message || "Failed to save your spot in line. Please try again.";
            setRequestError(msg);
        } finally {
            setSubmitting(false);
        }
    };

    // Customer marks arrival
    const handleApproveExtras = async () => {
        if (!activeBooking) return;
        setApprovingExtras(true);
        try {
            const res = await axiosInstance.post(`/queue/${activeBooking._id}/approve-extras`);
            if (res.data?.success) {
                setActiveBooking((prev) => ({
                    ...prev,
                    extraServices: res.data.data.extraServices,
                    totalAmount: res.data.data.totalAmount,
                    durationMinutes: res.data.data.durationMinutes,
                }));
                setProposedExtras(null);
            }
        } catch (err) {
            console.error("Failed to approve extras:", err);
        } finally {
            setApprovingExtras(false);
        }
    };

    const handleDeclineExtras = async () => {
        if (!activeBooking) return;
        try {
            await axiosInstance.post(`/queue/${activeBooking._id}/decline-extras`, { reason: "Customer declined" });
            setProposedExtras(null);
        } catch (err) {
            console.error("Failed to decline extras:", err);
        }
    };

    const handleCheckIn = async () => {
        if (!activeBooking) return;
        setCheckingIn(true);
        try {
            const res = await axiosInstance.post(`/queue/${activeBooking._id}/check-in`);
            if (res.data?.success) {
                setActiveBooking((prev) => ({
                    ...prev,
                    status: "arrived",
                    arrivedAt: res.data.data.arrivedAt,
                }));
            }
        } catch (err) {
            console.error("Check-in error:", err);
        } finally {
            setCheckingIn(false);
        }
    };

    if (loading) {
        return <BookingPageSkeleton />;
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // ACTIVE QUEUE TRACKER VIEW (when request is placed)
    // ─────────────────────────────────────────────────────────────────────────────
    if (activeBooking) {
        const status = activeBooking.status;

        return (
            <div className="min-h-screen bg-[#F8F9FC] py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center">
                <div className="w-full max-w-xl bg-white border border-[#E5E7EB] rounded-[18px] p-5 sm:p-8 relative overflow-hidden">
                    {turnSoonAlert && (
                        <div className="mb-6 bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-xl p-4 text-xs sm:text-sm font-bold flex items-center gap-3 shadow-lg animate-pulse">
                            <Sparkles className="w-6 h-6 flex-shrink-0" />
                            <span>{turnSoonAlert}</span>
                        </div>
                    )}
                    {graceExpiredAlert && (
                        <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs font-semibold flex items-center gap-3">
                            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                            <span>Your extra arrival time has ended. Please check in with the front desk now to keep your spot!</span>
                        </div>
                    )}
                    {proposedExtras && (
                        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                            <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl border border-[#D9AD2B]/30">
                                <div className="w-12 h-12 rounded-full bg-amber-100 text-[#D9AD2B] flex items-center justify-center mb-4 mx-auto">
                                    <Scissors className="w-6 h-6" />
                                </div>
                                <h3 className="text-xl font-bold text-gray-900 tracking-tight text-center mb-4">Extra Services Suggested</h3>
                                <p className="text-xs text-gray-500 text-center mb-4">
                                    Your stylist suggested these extra services for your visit:
                                </p>
                                <div className="bg-gray-50 rounded-xl p-4 mb-4 space-y-2 border border-stone-200/50">
                                    {(proposedExtras.proposedServices || []).map((s, idx) => (
                                        <div key={idx} className="flex justify-between items-center text-xs">
                                            <span className="font-semibold text-gray-800">{s.name} (~{s.durationMin}m)</span>
                                            <span className="font-bold text-gray-900">+₹{s.price}</span>
                                        </div>
                                    ))}
                                    <div className="border-t border-stone-200/70 pt-2 flex justify-between items-center text-sm font-black text-gray-900">
                                        <span>New Total:</span>
                                        <span className="text-[#D9AD2B]">₹{proposedExtras.newEstimatedTotal}</span>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        onClick={handleDeclineExtras}
                                        className="py-3 rounded-xl border border-gray-300 text-gray-700 font-bold text-xs hover:bg-gray-100 transition-colors"
                                    >
                                        Decline
                                    </button>
                                    <button
                                        onClick={handleApproveExtras}
                                        disabled={approvingExtras}
                                        className="py-3 rounded-xl bg-[#D9AD2B] text-white font-bold text-xs hover:bg-[#B99422] transition-colors flex items-center justify-center gap-1 shadow-md"
                                    >
                                        {approvingExtras ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                        <span>Accept</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    <div className="absolute top-0 right-0 w-64 h-64 bg-[#D9AD2B] opacity-[0.03] rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none"></div>

                    {/* STATUS 1: REQUESTED (Awaiting Acceptance) */}
                    {status === "requested" && (
                        <div className="text-center py-6">
                            <div className="w-20 h-20 rounded-full bg-amber-50 border-2 border-amber-200 flex items-center justify-center mx-auto mb-6 relative">
                                <span className="absolute inset-0 rounded-full border-2 border-[#D9AD2B] animate-ping opacity-25"></span>
                                <Hourglass className="w-8 h-8 text-[#D9AD2B] animate-pulse" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Request Sent to Salon</h2>
                            <p className="text-gray-500 text-sm max-w-md mx-auto mb-6">
                                <strong>{salon?.name}</strong> has received your service request. The salon team will accept your entry into the queue shortly.
                            </p>
                            <div className="bg-amber-50/60 border border-amber-100 rounded-xl p-4 text-xs text-amber-800 font-medium">
                                <p className="font-bold mb-1">⏱ Estimated Wait Once Admitted</p>
                                <p className="text-amber-900 font-bold text-base">
                                    ~{activeBooking.estimatedWaitMin || 10} – {activeBooking.estimatedWaitMax || 25} mins
                                </p>
                            </div>

                            {activeBooking.verificationPin && (
                                <div className="mt-6 max-w-sm mx-auto rounded-xl border-2 border-dashed border-[#D9AD2B] bg-gradient-to-r from-amber-50/90 to-orange-50/60 p-5 shadow-sm">
                                    <span className="text-[11px] font-semibold text-amber-800 bg-amber-200/60 px-2.5 py-0.5 rounded-md inline-block">
                                        Booking Code
                                    </span>
                                    <p className="text-3xl font-black font-mono tracking-pin text-[#111B32] my-2">
                                        {activeBooking.verificationPin}
                                    </p>
                                    <p className="text-xs text-amber-900 font-medium">Show this 4-digit code when you reach the salon.</p>
                                </div>
                            )}

                            <div className="mt-8">
                                <button
                                    onClick={() => navigate("/bookings")}
                                    className="text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 px-4 py-2 rounded-lg transition-all"
                                >
                                    View In My Bookings
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STATUS 2: WAITING / ACCEPTED (Customer in active queue) */}
                    {status === "waiting" && (
                        <div className="text-center py-4">
                            <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-1.5 rounded-full text-xs font-bold mb-6 border border-emerald-200">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                Accepted by Salon
                            </div>

                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">You Are In Line!</h2>
                            <p className="text-gray-500 text-sm mb-6">Head towards <strong>{salon?.name}</strong>.</p>

                            {/* Big Queue Position Display */}
                            <div className="bg-gradient-to-br from-[#111B32] to-gray-900 rounded-xl p-6 text-white shadow-xl mb-6 border border-[#D9AD2B]/30">
                                <p className="text-xs font-semibold text-[#D9AD2B]">Your Spot in Line</p>
                                <p className="text-5xl sm:text-6xl font-black font-sans my-2 tracking-tight text-white">
                                    #{activeBooking.queuePosition || 1}
                                </p>
                                <p className="text-xs text-gray-400">
                                    Estimated Wait: <span className="text-[#D9AD2B] font-bold">~{activeBooking.estimatedWaitMin || 0} – {activeBooking.estimatedWaitMax || 15} mins</span>
                                </p>
                            </div>

                            {/* 4-Digit Check-In PIN */}
                            {activeBooking.verificationPin && (
                                <div className="mb-6 rounded-xl border border-dashed border-[#D9AD2B] bg-amber-50/50 p-5">
                                    <p className="text-xs font-semibold text-amber-700">Booking Code</p>
                                    <p className="text-3xl font-black tracking-pin text-[#111B32] my-1">
                                        {activeBooking.verificationPin}
                                    </p>
                                    <p className="text-[11px] text-gray-500">Show this 4-digit code when you reach the salon.</p>
                                </div>
                            )}

                            {/* Arrival Check-in Action */}
                            <button
                                onClick={handleCheckIn}
                                disabled={checkingIn}
                                className="w-full py-4 rounded-xl font-bold text-sm bg-[#D9AD2B] text-white hover:bg-[#B99422] active:scale-[0.99] transition-all shadow-lg flex items-center justify-center gap-2 mb-4"
                            >
                                {checkingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : <MapPin className="w-5 h-5" />}
                                <span>I Have Arrived at the Salon</span>
                            </button>

                            <button
                                onClick={() => navigate("/bookings")}
                                className="text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 px-4 py-2 rounded-lg transition-all"
                            >
                                Go to My Bookings
                            </button>
                        </div>
                    )}

                    {/* STATUS 3: ARRIVED (Checked in at salon) */}
                    {status === "arrived" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                                <CheckCircle2 className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Checked In Successfully</h2>
                            <p className="text-gray-500 text-sm mb-6">
                                You are marked as arrived at <strong>{salon?.name}</strong>. Please relax in the waiting area.
                            </p>

                            <div className="bg-white rounded-[16px] p-5 border border-[#E5E7EB] mb-6">
                                <div className="flex justify-between items-center mb-2">
                                    <span className="text-xs text-gray-500">Spot in Line</span>
                                    <span className="font-bold text-gray-900 text-lg">#{activeBooking.queuePosition}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-xs text-gray-500">Booking Code</span>
                                    <span className="font-bold text-amber-600 font-mono text-xl tracking-widest">{activeBooking.verificationPin}</span>
                                </div>
                            </div>

                            <NavLink
                                to="/bookings"
                                className="inline-block bg-[#111B32] text-white px-8 py-3 rounded-xl font-bold text-xs hover:bg-black transition-colors"
                            >
                                Track in My Bookings
                            </NavLink>
                        </div>
                    )}

                    {/* STATUS 4: IN_PROGRESS */}
                    {status === "in_progress" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 rounded-full bg-[#D9AD2B]/20 text-[#D9AD2B] flex items-center justify-center mx-auto mb-4">
                                <Scissors className="w-8 h-8 animate-bounce" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Service In Progress</h2>
                            <p className="text-gray-500 text-sm mb-6">
                                Your service is currently underway{activeBooking.staffName ? ` with ${activeBooking.staffName}` : ""}! Enjoy your experience.
                            </p>
                            <NavLink
                                to="/bookings"
                                className="inline-block bg-[#111B32] text-white px-8 py-3 rounded-xl font-bold text-xs hover:bg-black transition-colors"
                            >
                                View Booking Details
                            </NavLink>
                        </div>
                    )}

                    {/* STATUS 5: COMPLETED */}
                    {status === "completed" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                                <Check className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Service Completed!</h2>
                            <p className="text-gray-500 text-sm mb-6">
                                Thank you for visiting <strong>{salon?.name}</strong>. We hope you loved your look!
                            </p>
                            <NavLink
                                to="/home"
                                className="inline-block bg-[#111B32] text-white px-8 py-3 rounded-xl font-bold text-xs hover:bg-black transition-colors"
                            >
                                Back to Home
                            </NavLink>
                        </div>
                    )}

                    {/* STATUS 6: REJECTED */}
                    {status === "rejected" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                                <XCircle className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Request Declined</h2>
                            <p className="text-gray-600 text-sm mb-4">
                                {activeBooking.rejectionReason || "The salon is unable to take more customers right now."}
                            </p>
                            <p className="text-xs text-gray-400 mb-6">No charges have been made. You can try another salon or request again later.</p>
                            <button
                                onClick={() => setActiveBooking(null)}
                                className="bg-[#111B32] text-white px-8 py-3 rounded-xl font-bold text-xs hover:bg-black transition-colors"
                            >
                                Modify Request
                            </button>
                        </div>
                    )}

                    {/* STATUS 7: EXPIRED */}
                    {status === "expired" && (
                        <div className="text-center py-6">
                            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
                                <Hourglass className="w-8 h-8" />
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-2">Request Timed Out</h2>
                            <p className="text-gray-600 text-sm mb-6">
                                The salon didn't respond in time. You haven't been charged anything.
                            </p>
                            <button
                                onClick={() => setActiveBooking(null)}
                                className="bg-[#111B32] text-white px-8 py-3 rounded-xl font-bold text-xs hover:bg-black transition-colors"
                            >
                                Try Again
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // NEW ON-DEMAND QUEUE REQUEST INTERFACE
    // ─────────────────────────────────────────────────────────────────────────────
    const queueSummary = queueData?.summary;
    const isSalonOpen = queueData?.salon?.isCurrentlyOpen ?? salon?.isOpen ?? true;
    const isAccepting = queueSummary ? queueSummary.isAccepting : true;
    const isPaused = queueSummary ? queueSummary.isPaused : false;
    const isQueueFull = queueSummary && queueSummary.waitingCount >= queueSummary.maxCapacity;

    const canJoinQueue = isSalonOpen && isAccepting && !isPaused && !isQueueFull;

    const salonThumb = salon?.images?.[0]?.url || salon?.images?.[0] || salon?.image || salonPlaceholder;
    const minServicePrice = services.length > 0 ? Math.min(...services.map((s) => Number(s.price) || 0)) : null;

    return (
        <div className="booking-flow flex flex-col bg-[#F8F9FC] font-sans min-h-screen">
            {/* Dedicated Salon Header Bar */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => navigate(`/shop/${id}`)}
                        aria-label="Back to salon"
                        className="p-1.5 -ml-1.5 rounded-lg hover:bg-gray-100 text-gray-800 transition-colors shrink-0"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <img
                        src={salonThumb}
                        alt={salon?.name || "Salon"}
                        className="w-10 h-10 rounded-lg object-cover border border-stone-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-base font-bold text-gray-900 truncate leading-tight">
                            {salon?.name || "Salon"}
                        </p>
                        <p className="text-xs text-gray-500 truncate mt-0.5 flex items-center gap-0.5">
                            {minServicePrice !== null ? `₹${minServicePrice} onwards | ` : ""}
                            <MapPin size={10} className="shrink-0 text-gray-400" />
                            {salon?.address || salon?.city || "Location"}
                        </p>
                    </div>
                </div>
            </header>

            <main className="flex-1 pt-4 sm:pt-6 pb-24 lg:pb-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

                    {/* Header */}
                    <div className="mb-4 sm:mb-6">
                        <div className="flex items-center gap-3">
                            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Join Live Line & Book</h1>
                            <span className={`text-[11px] font-semibold px-3 py-1 rounded-full border ${
                                canJoinQueue
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : isPaused
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                            }`}>
                                {canJoinQueue ? "Open for Walk-ins" : isPaused ? "Line Paused" : "Not Accepting"}
                            </span>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                            Save your spot in line at <span className="text-[#D9AD2B] font-semibold">{salon?.name}</span>
                        </p>
                    </div>

                    {/* LIVE SALON QUEUE STATUS BANNER */}
                    <div className="mb-5 sm:mb-6 bg-white border border-[#E5E7EB] rounded-[18px] md:rounded-[22px] p-4 md:p-6">
                        <div className="flex flex-col md:grid md:grid-cols-[1.5fr_1fr_0.8fr] md:items-center">
                            {/* Column 1 / Mobile Row 1: Estimated Wait Time */}
                            <div className="flex items-center gap-3 md:gap-4 min-w-0 md:pr-6">
                                <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-[#D9AD2B] shrink-0">
                                    <Clock size={20} />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[13px] md:text-xs font-medium text-gray-500 leading-snug">Estimated Wait Time</p>
                                    <p className="text-[18px] sm:text-xl font-bold text-gray-900 mt-0.5 leading-tight truncate">
                                        ~{queueSummary?.estimatedWaitRangeForNewCustomer?.min || 5} – {queueSummary?.estimatedWaitRangeForNewCustomer?.max || 20} mins wait
                                    </p>
                                </div>
                            </div>

                            {/* Mobile Divider */}
                            <div className="my-3 border-t border-[#E5E7EB] md:hidden" />

                            {/* Columns 2 & 3 / Mobile Row 2: People Ahead & Max Spots */}
                            <div className="grid grid-cols-2 items-center md:contents">
                                <div className="min-w-0 pr-3 md:px-6 md:border-l md:border-[#E5E7EB]">
                                    <p className="text-[13px] md:text-xs font-medium text-gray-500 leading-snug">People Ahead of You</p>
                                    <p className="text-[18px] sm:text-lg font-bold text-gray-900 mt-0.5 leading-tight">
                                        {queueSummary?.waitingCount || 0} customer{(queueSummary?.waitingCount || 0) === 1 ? "" : "s"}
                                    </p>
                                </div>
                                <div className="min-w-0 pl-4 border-l border-[#E5E7EB] md:pl-6">
                                    <p className="text-[13px] md:text-xs font-medium text-gray-500 leading-snug">Max Spots</p>
                                    <p className="text-[18px] sm:text-lg font-bold text-gray-900 mt-0.5 leading-tight">
                                        {queueSummary?.waitingCount || 0} / {queueSummary?.totalSeats || salon?.totalSeats || salon?.maxConcurrentStaff || queueSummary?.maxCapacity || 6}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {requestError && (
                        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{requestError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 lg:gap-8">
                        {/* LEFT COLUMN: SELECTIONS */}
                        <div className="lg:col-span-2 space-y-6 lg:space-y-8">

                            {/* 1. Services Section */}
                            <section>
                                <div className="flex items-center gap-2 mb-3">
                                    <span className="bg-[#111B32] text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-sans">1</span>
                                    <h2 className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">Select Desired Services</h2>
                                </div>
                                <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-3.5">
                                    {services.length > 0 ? (
                                        services.map((service) => {
                                            const isSelected = selectedServices.some((s) => (s._id || s.serviceId) === service._id);
                                            return (
                                                <button
                                                    key={service._id}
                                                    onClick={() => toggleService(service)}
                                                    className={`group relative p-3.5 rounded-[14px] border transition-all flex flex-col justify-between text-left ${
                                                        isSelected
                                                            ? "border-[#D9AD2B] bg-[#FDFAF0]"
                                                            : "border-[#E5E7EB] bg-white hover:border-[#9CA3AF]"
                                                    }`}
                                                    type="button"
                                                >
                                                    {/* Top: Duration pill & Radio/Check */}
                                                    <div className="flex items-center justify-between w-full mb-2">
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 bg-gray-50 group-hover:bg-gray-100 px-2 py-0.5 rounded-md">
                                                            <Clock size={10} className="text-[#D9AD2B]" />
                                                            {service.durationMin || service.duration || 30}m
                                                        </span>
                                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                                                            isSelected
                                                                ? "bg-[#D9AD2B] border-[#D9AD2B] text-white shadow-sm"
                                                                : "border-gray-300 bg-white group-hover:border-gray-400"
                                                        }`}>
                                                            {isSelected && <Check size={11} strokeWidth={3} />}
                                                        </div>
                                                    </div>

                                                    {/* Middle: Service Title & Description */}
                                                    <div className="my-1.5 flex-1 min-w-0 pr-2">
                                                        <h3 className={`font-bold text-sm leading-snug transition-colors line-clamp-2 ${
                                                            isSelected ? "text-gray-900" : "text-gray-800"
                                                        }`}>
                                                            {service.name}
                                                        </h3>
                                                        {service.description && (
                                                            <p className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">
                                                                {service.description}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Bottom: Price */}
                                                    <div className="mt-2 pt-2 border-t border-stone-200/50 flex items-center justify-between w-full">
                                                        <span className="text-[10px] font-semibold text-gray-400">Price</span>
                                                        <span className={`text-base font-black font-sans transition-colors ${
                                                            isSelected ? "text-[#D9AD2B]" : "text-gray-900"
                                                        }`}>
                                                            ₹{service.price}
                                                        </span>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    ) : (
                                        <div className="col-span-full text-center py-10 bg-white rounded-[14px] border border-dashed border-[#E5E7EB] text-gray-400 text-sm">
                                            No active services catalog found for this salon.
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* 2. Stylist Section (Optional) */}
                            <section>
                                <div className="flex items-center gap-2 mb-3">
                                    <span className="bg-[#111B32] text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-sans">2</span>
                                    <h2 className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">Preferred Stylist (Optional)</h2>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                    {staffMembers.length > 0 ? (
                                        staffMembers.map((staff) => (
                                            <button
                                                key={staff._id}
                                                onClick={() => setSelectedStaff(selectedStaff?._id === staff._id ? null : staff)}
                                                className={`cursor-pointer p-3.5 rounded-[14px] border transition-all text-center ${
                                                    selectedStaff?._id === staff._id
                                                        ? "border-[#D9AD2B] bg-[#FDFAF0]"
                                                        : "border-[#E5E7EB] bg-white hover:border-[#9CA3AF]"
                                                }`}
                                                type="button"
                                            >
                                                <div className="relative inline-block mb-3">
                                                    <div className="w-12 h-12 rounded-full bg-[#111B32] flex items-center justify-center text-white font-bold text-base border-2 border-[#D9AD2B]/20 mx-auto">
                                                        {staff.name?.charAt(0).toUpperCase()}
                                                    </div>
                                                    {selectedStaff?._id === staff._id && (
                                                        <div className="absolute -bottom-1 -right-1 bg-[#D9AD2B] p-1 rounded-full text-white">
                                                            <Check size={10} strokeWidth={4} />
                                                        </div>
                                                    )}
                                                </div>
                                                <h3 className="font-semibold text-gray-900 text-xs md:text-sm truncate">{staff.name}</h3>
                                                <p className="text-[11px] text-gray-400 truncate mt-0.5">{staff.role || "Stylist"}</p>
                                            </button>
                                        ))
                                    ) : (
                                        <div className="col-span-full text-center py-6 bg-white rounded-[14px] border border-dashed border-[#E5E7EB] text-gray-400 text-sm">
                                            You'll get the first free stylist when you arrive.
                                        </div>
                                    )}
                                </div>
                            </section>

                        </div>

                        {/* RIGHT COLUMN: QUEUE REQUEST SUMMARY */}
                        <div className="lg:col-span-1">
                            <div className="bg-white border border-[#E5E7EB] rounded-[18px] p-4 sm:p-6 sticky top-20">
                                <h2 className="text-xl font-bold text-gray-900 tracking-tight mb-4 border-b border-[#E5E7EB] pb-3">
                                    Booking Summary
                                </h2>

                                <div className="space-y-4 mb-6">
                                    {selectedServices.length > 0 ? (
                                        <>
                                            {selectedServices.map((s) => (
                                                <div key={s._id || s.serviceId} className="flex justify-between items-start text-sm">
                                                    <div>
                                                        <span className="text-gray-800 font-medium block">{s.name}</span>
                                                        <span className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                                                            <Clock size={10} className="text-[#D9AD2B]" />
                                                            {s.durationMin || s.duration || 30} mins
                                                        </span>
                                                    </div>
                                                    <span className="font-bold text-gray-900">₹{s.price}</span>
                                                </div>
                                            ))}
                                            <div className="flex justify-between items-center text-xs text-gray-500 pt-3 border-t border-[#E5E7EB]">
                                                <span>Estimated Total Time</span>
                                                <span className="font-semibold text-gray-800">{combinedDurationMin} mins</span>
                                            </div>
                                        </>
                                    ) : (
                                        <p className="text-sm text-gray-400 italic">No services selected yet</p>
                                    )}
                                </div>

                                {selectedStaff && (
                                    <div className="mb-6 pt-4 border-t border-gray-50">
                                        <p className="text-xs font-semibold text-gray-400 mb-2">Preferred Stylist</p>
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-[#111B32] flex items-center justify-center text-white font-bold text-xs border border-[#D9AD2B]/20">
                                                {selectedStaff.name?.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="text-sm font-bold text-gray-900">{selectedStaff.name}</span>
                                        </div>
                                    </div>
                                )}

                                <div className="pt-6 border-t border-[#E5E7EB] mt-6 space-y-4">
                                    <div className="flex justify-between items-center">
                                        <span className="text-sm text-gray-500">Est. Total Amount</span>
                                        <span className="text-2xl font-black font-sans text-[#111B32]">₹{subtotal}</span>
                                    </div>
                                    <p className="text-[11px] text-gray-400 leading-relaxed">
                                        Payment is collected at the salon after your service is completed.
                                    </p>

                                    <button
                                        onClick={handleRequestService}
                                        disabled={!canJoinQueue || submitting || selectedServices.length === 0}
                                        className={`hidden lg:flex w-full py-3 sm:py-3.5 rounded-xl font-bold text-sm sm:text-base transition-all items-center justify-center gap-2 ${
                                            canJoinQueue && selectedServices.length > 0 && !submitting
                                                ? "bg-[#D9AD2B] hover:bg-[#B99422] text-white active:scale-[0.99]"
                                                : "bg-gray-200 text-gray-400 cursor-not-allowed shadow-none"
                                        }`}
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                        ) : (
                                            <Users className="w-5 h-5" />
                                        )}
                                        <span>
                                            {!isSalonOpen
                                                ? "Salon Closed"
                                                : isPaused
                                                ? "Line Paused"
                                                : isQueueFull
                                                ? "Line Full"
                                                : "Proceed to book"}
                                        </span>
                                    </button>

                                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 text-center pt-2">
                                        <ShieldCheck size={14} className="text-[#D9AD2B]" />
                                        <span>Live line tracking once confirmed</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </main>

            {/* Fixed Mobile Bottom Booking Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-stone-200/80 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-500 truncate">
                        {selectedServices.length > 0
                            ? `${selectedServices.length} ${selectedServices.length === 1 ? "service" : "services"} · ${combinedDurationMin}m`
                            : "Select a service"}
                    </p>
                    <p className="text-lg font-extrabold text-gray-900 leading-tight">
                        ₹{subtotal}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleRequestService}
                    disabled={!canJoinQueue || submitting || selectedServices.length === 0}
                    className={`px-6 py-3 rounded-xl font-bold text-sm transition-all flex items-center gap-2 shrink-0 ${
                        canJoinQueue && selectedServices.length > 0 && !submitting
                            ? "bg-[#111B32] hover:bg-black text-white shadow-md active:scale-[0.98]"
                            : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                        {!isSalonOpen
                            ? "Salon Closed"
                            : isPaused
                            ? "Line Paused"
                            : isQueueFull
                            ? "Line Full"
                            : "Proceed to book"}
                    </span>
                </button>
            </div>
        </div>
    );
}

