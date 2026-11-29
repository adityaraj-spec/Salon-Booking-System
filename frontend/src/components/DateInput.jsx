import React, { useRef } from "react";
import { Calendar } from "lucide-react";

/**
 * Formats an ISO date string (YYYY-MM-DD) or Date into DD/MM/YYYY.
 */
export const formatDateDDMMYYYY = (value) => {
    if (!value) return "";
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [year, month, day] = value.split("-");
        return `${day}/${month}/${year}`;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("en-GB");
};

/**
 * Native date picker input that always renders dates in DD/MM/YYYY format
 * regardless of the user's browser or OS locale.
 */
export default function DateInput({
    id,
    value,
    min,
    max,
    onChange,
    className = "",
    iconSize = 12,
    showIcon = true,
    ariaLabel,
}) {
    const inputRef = useRef(null);

    const handleOpenPicker = () => {
        try {
            inputRef.current?.showPicker?.();
        } catch {
            // Native transparent input overlay handles fallback click/tap
        }
    };

    return (
        <span
            onClick={handleOpenPicker}
            className={`relative inline-flex items-center gap-1.5 cursor-pointer select-none ${className}`}
        >
            <span>{formatDateDDMMYYYY(value) || "DD/MM/YYYY"}</span>
            {showIcon && <Calendar size={iconSize} className="shrink-0 opacity-70" />}
            <input
                ref={inputRef}
                id={id}
                aria-label={ariaLabel}
                type="date"
                value={value || ""}
                min={min}
                max={max}
                onChange={onChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
        </span>
    );
}
