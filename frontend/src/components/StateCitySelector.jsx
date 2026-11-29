import { useState, useEffect, useRef } from "react";
import { Search, ChevronDown, X, Check, MapPin } from "lucide-react";
import { State, City } from "country-state-city";

export function StateCitySelector({
    stateValue = "",
    cityValue = "",
    onStateChange,
    onCityChange,
    stateError = "",
    cityError = "",
    stateName = "state",
    cityName = "city",
    className = "",
    gridCols = "grid-cols-1 sm:grid-cols-2",
    labelClassName = "block text-sm font-medium text-gray-700 mb-2",
    inputClassName = "w-full bg-white border border-gray-300 rounded-lg p-3 sm:py-2.5 sm:px-4 text-gray-800 text-sm font-medium focus:outline-none focus:ring-2 focus:border-[#D9AD2B] focus:ring-[#D9AD2B]/20 transition-all pr-10 shadow-2xs",
}) {
    const allStates = State.getStatesOfCountry("IN");

    // State dropdown state
    const [isStateOpen, setIsStateOpen] = useState(false);
    const [stateSearch, setStateSearch] = useState(stateValue || "");

    // City dropdown state
    const [isCityOpen, setIsCityOpen] = useState(false);
    const [citySearch, setCitySearch] = useState(cityValue || "");

    const stateContainerRef = useRef(null);
    const cityContainerRef = useRef(null);

    // Sync input text when external value changes
    useEffect(() => {
        setStateSearch(stateValue || "");
    }, [stateValue]);

    useEffect(() => {
        setCitySearch(cityValue || "");
    }, [cityValue]);

    // Find current state object to fetch cities
    const currentStateObj = allStates.find(
        (s) =>
            s.name.toLowerCase() === (stateValue || "").toLowerCase() ||
            s.isoCode.toLowerCase() === (stateValue || "").toLowerCase()
    );

    const availableCities = currentStateObj
        ? City.getCitiesOfState("IN", currentStateObj.isoCode)
        : [];

    // Filter states based on user search
    const filteredStates = allStates.filter((s) =>
        s.name.toLowerCase().includes(stateSearch.toLowerCase())
    );

    // Filter cities based on user search
    const filteredCities = availableCities.filter((c) =>
        c.name.toLowerCase().includes(citySearch.toLowerCase())
    );

    // Handle outside clicks to close dropdowns
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (
                stateContainerRef.current &&
                !stateContainerRef.current.contains(e.target)
            ) {
                setIsStateOpen(false);
                setStateSearch(stateValue || "");
            }
            if (
                cityContainerRef.current &&
                !cityContainerRef.current.contains(e.target)
            ) {
                setIsCityOpen(false);
                setCitySearch(cityValue || "");
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [stateValue, cityValue]);

    const handleSelectState = (state) => {
        setStateSearch(state.name);
        setIsStateOpen(false);
        onStateChange(state.name);
        // Clear city when state changes
        setCitySearch("");
        onCityChange("");
    };

    const handleSelectCity = (city) => {
        setCitySearch(city.name);
        setIsCityOpen(false);
        onCityChange(city.name);
    };

    return (
        <div className={`grid ${gridCols} gap-4 ${className}`}>
            {/* Hidden inputs to guarantee standard HTML form submission */}
            <input type="hidden" name={stateName} value={stateValue || ""} />
            <input type="hidden" name={cityName} value={cityValue || ""} />

            {/* State Picker */}
            <div className="relative" ref={stateContainerRef}>
                <label className={labelClassName}>State</label>
                <div className="relative">
                    <input
                        type="text"
                        placeholder="Select or search state..."
                        value={stateSearch}
                        onChange={(e) => {
                            setStateSearch(e.target.value);
                            setIsStateOpen(true);
                            if (!e.target.value) {
                                onStateChange("");
                                onCityChange("");
                            }
                        }}
                        onFocus={() => setIsStateOpen(true)}
                        className={`${inputClassName} ${
                            stateError ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
                        }`}
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-gray-400 pointer-events-none">
                        {stateValue ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setStateSearch("");
                                    onStateChange("");
                                    onCityChange("");
                                    setIsStateOpen(true);
                                }}
                                className="pointer-events-auto p-1 hover:text-gray-600 transition-colors"
                            >
                                <X size={14} />
                            </button>
                        ) : (
                            <Search size={14} />
                        )}
                        <ChevronDown size={14} className={`transition-transform duration-200 ${isStateOpen ? "rotate-180" : ""}`} />
                    </div>
                </div>

                {stateError && (
                    <p className="text-xs text-red-600 mt-1.5 font-medium">{stateError}</p>
                )}

                {/* State Dropdown List */}
                {isStateOpen && (
                    <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden max-h-56 overflow-y-auto no-scrollbar">
                        {filteredStates.length > 0 ? (
                            filteredStates.map((st) => {
                                const isSelected = (stateValue || "").toLowerCase() === st.name.toLowerCase();
                                return (
                                    <button
                                        key={st.isoCode}
                                        type="button"
                                        onClick={() => handleSelectState(st)}
                                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between border-b border-gray-50 last:border-0 ${
                                            isSelected
                                                ? "bg-[#D9AD2B]/10 text-gray-900 font-semibold"
                                                : "text-gray-700 hover:bg-gray-50"
                                        }`}
                                    >
                                        <span>{st.name}</span>
                                        {isSelected && <Check size={14} className="text-[#D9AD2B]" />}
                                    </button>
                                );
                            })
                        ) : (
                            <div className="p-4 text-xs text-gray-400 text-center italic">
                                No state found matching "{stateSearch}"
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* City Picker */}
            <div className="relative" ref={cityContainerRef}>
                <label className={labelClassName}>City</label>
                <div className="relative">
                    <input
                        type="text"
                        placeholder={currentStateObj ? "Select or search city..." : "Select state first..."}
                        disabled={!currentStateObj}
                        value={citySearch}
                        onChange={(e) => {
                            setCitySearch(e.target.value);
                            setIsCityOpen(true);
                            onCityChange(e.target.value);
                        }}
                        onFocus={() => {
                            if (currentStateObj) setIsCityOpen(true);
                        }}
                        className={`${inputClassName} disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed ${
                            cityError ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
                        }`}
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-gray-400 pointer-events-none">
                        {cityValue && currentStateObj ? (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setCitySearch("");
                                    onCityChange("");
                                    setIsCityOpen(true);
                                }}
                                className="pointer-events-auto p-1 hover:text-gray-600 transition-colors"
                            >
                                <X size={14} />
                            </button>
                        ) : (
                            <MapPin size={14} />
                        )}
                        <ChevronDown size={14} className={`transition-transform duration-200 ${isCityOpen ? "rotate-180" : ""}`} />
                    </div>
                </div>

                {cityError && (
                    <p className="text-xs text-red-600 mt-1.5 font-medium">{cityError}</p>
                )}

                {/* City Dropdown List */}
                {isCityOpen && currentStateObj && (
                    <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden max-h-56 overflow-y-auto no-scrollbar">
                        {filteredCities.length > 0 ? (
                            filteredCities.map((ct) => {
                                const isSelected = (cityValue || "").toLowerCase() === ct.name.toLowerCase();
                                return (
                                    <button
                                        key={ct.name}
                                        type="button"
                                        onClick={() => handleSelectCity(ct)}
                                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between border-b border-gray-50 last:border-0 ${
                                            isSelected
                                                ? "bg-[#D9AD2B]/10 text-gray-900 font-semibold"
                                                : "text-gray-700 hover:bg-gray-50"
                                        }`}
                                    >
                                        <span>{ct.name}</span>
                                        {isSelected && <Check size={14} className="text-[#D9AD2B]" />}
                                    </button>
                                );
                            })
                        ) : (
                            <div className="p-4 text-xs text-gray-400 text-center italic">
                                {citySearch ? `No city found matching "${citySearch}"` : "No cities available"}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default StateCitySelector;
