import {
    FileText,
    Plus,
    Scissors,
    Lock,
    CheckCircle,
    Loader2,
} from "lucide-react";

const getStatusMeta = (status) => {
    switch (status) {
        case "waiting":
        case "accepted":
            return {
                label: "On the way",
                badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
                dotClass: "bg-blue-500",
            };
        case "arrived":
        case "ready_to_start":
            return {
                label: "Arrived & waiting",
                badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
                dotClass: "bg-emerald-500 animate-pulse",
            };
        case "in_progress":
            return {
                label: "In service",
                badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
                dotClass: "bg-[#D4AF37] animate-pulse",
            };
        case "completed":
            return {
                label: "Completed",
                badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
                dotClass: "bg-emerald-500",
            };
        default:
            return {
                label: status ? status.replace(/_/g, " ").charAt(0).toUpperCase() + status.replace(/_/g, " ").slice(1).toLowerCase() : "Updated",
                badgeClass: "bg-gray-100 text-gray-600 border-gray-200",
                dotClass: "bg-gray-400",
            };
    }
};

export function QueueEntryCard({
    booking,
    isHistory = false,
    stylistName = null,
    pinValue = "",
    onPinChange,
    onStartService,
    isStarting = false,
    onCompleteService,
    onAddService,
    onViewDetails,
}) {
    const statusMeta = getStatusMeta(booking.status);
    const isInProgress = booking.status === "in_progress";
    const isActiveQueue = !isHistory && !isInProgress;
    const customerName = booking.customer?.fullName || booking.guestName || "Customer";

    const handlePinSubmit = (e) => {
        e.preventDefault();
        onStartService?.(e, booking);
    };

    return (
        <article className="bg-white border border-[#E5E7EB] rounded-[16px] sm:rounded-[20px] p-4 sm:p-6 transition-all duration-150 hover:border-[#D1D5DB] shadow-soft-xs">
            {/* ROW 1 – CUSTOMER HEADER */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    {/* Dark navy queue badge: Line #1 */}
                    <div className="px-3 py-1.5 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0 shadow-sm">
                        <span className="text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">
                            Line #{booking.queuePosition || 1}
                        </span>
                    </div>

                    <div className="min-w-0 flex-1">
                        <h3 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                            {customerName}
                        </h3>
                        {stylistName && (
                            <p className="text-xs text-gray-500 mt-0.5 truncate">
                                Stylist: <span className="font-medium text-gray-700">{stylistName}</span>
                            </p>
                        )}
                    </div>
                </div>

                {/* Status badge */}
                <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 whitespace-nowrap ${statusMeta.badgeClass}`}
                >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                    <span>{statusMeta.label}</span>
                </span>
            </div>

            {/* ROW 2 – BOOKING ACTIONS */}
            <div className="mt-3.5 sm:mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onViewDetails?.(booking);
                    }}
                    className="h-10 min-h-[40px] px-3 sm:px-4 rounded-xl bg-white border border-[#E5E7EB] hover:border-gray-400 hover:bg-gray-50 text-[#0F172A] text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer active:scale-[0.99]"
                >
                    <FileText size={15} className="text-gray-500 shrink-0" />
                    <span>Booking Details</span>
                </button>

                {!isHistory && onAddService ? (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onAddService(booking);
                        }}
                        className="h-10 min-h-[40px] px-3 sm:px-4 rounded-xl bg-white border border-[#D4AF37] hover:bg-[#FDFAF0] text-[#947623] text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap cursor-pointer active:scale-[0.99]"
                    >
                        <Plus size={15} className="text-[#D4AF37] shrink-0" />
                        <span>Add Service</span>
                    </button>
                ) : (
                    <div className="h-10 min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-gray-50 border border-[#E5E7EB] text-gray-500 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5">
                        <CheckCircle size={14} className="text-emerald-600 shrink-0" />
                        <span>{booking.status === "completed" ? "Paid" : statusMeta.label}</span>
                    </div>
                )}
            </div>

            {/* DIVIDER */}
            <div className="my-3.5 sm:my-4 border-t border-[#E5E7EB]" />

            {/* ROW 3 – PIN VERIFICATION & SERVICE ACTION */}
            {isActiveQueue && (
                <form
                    onSubmit={handlePinSubmit}
                    noValidate
                    className="flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center gap-2.5 sm:gap-3"
                >
                    {/* LEFT: PIN input with Lock icon */}
                    <div className="relative flex-1 min-w-0">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                            <Lock size={15} />
                        </div>
                        <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="Enter PIN"
                            value={pinValue}
                            onChange={(e) => onPinChange?.(booking._id, e.target.value.replace(/\D/g, ""))}
                            className="w-full h-10 min-h-[40px] pl-9 pr-3 text-center min-[380px]:text-left font-mono font-bold text-sm tracking-widest text-[#0F172A] border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37]/30 transition-all placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-gray-400"
                        />
                    </div>

                    {/* RIGHT: Start Service button */}
                    <button
                        type="submit"
                        disabled={isStarting}
                        className="h-10 min-h-[40px] px-5 sm:px-6 rounded-xl bg-[#D4AF37] hover:bg-[#B8962E] text-white text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 shrink-0 shadow-sm cursor-pointer active:scale-[0.99] disabled:opacity-60"
                    >
                        {isStarting ? (
                            <Loader2 size={15} className="animate-spin" />
                        ) : (
                            <Scissors size={15} className="shrink-0" />
                        )}
                        <span>Start Service</span>
                    </button>
                </form>
            )}

            {isInProgress && (
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-amber-800 font-medium bg-amber-50 px-3 py-2 rounded-xl border border-amber-200">
                        <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-pulse shrink-0" />
                        <span>In service</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => onCompleteService?.(booking)}
                        className="h-10 min-h-[40px] px-5 sm:px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99]"
                    >
                        <CheckCircle size={15} className="shrink-0" />
                        <span>Complete</span>
                    </button>
                </div>
            )}

            {isHistory && (
                <div className="flex items-center justify-between text-xs text-gray-500">
                    <span className="font-mono text-gray-400">ID: {booking._id?.slice(-8)}</span>
                    <span className="font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5">
                        <CheckCircle size={13} />
                        <span>{booking.status === "completed" ? "Service completed" : statusMeta.label}</span>
                    </span>
                </div>
            )}
        </article>
    );
}

export default QueueEntryCard;
