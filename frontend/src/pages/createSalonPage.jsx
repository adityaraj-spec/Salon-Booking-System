const INDIAN_STATES_AND_UTS = [
    "Andaman and Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Ladakh",
    "Lakshadweep",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Puducherry",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal"
];

import { useEffect, useRef, useState } from "react";
import { MapPin, Clock, Camera, Plus, Trash2, Store, X, Phone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../api/axiosConfig";

export function CreateSalonPage() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [openingTimeVal, setOpeningTimeVal] = useState("9:00");
    const [openingPeriod, setOpeningPeriod] = useState("AM");
    const [closingTimeVal, setClosingTimeVal] = useState("8:00");
    const [closingPeriod, setClosingPeriod] = useState("PM");
    const [imageFiles, setImageFiles] = useState([]);
    const [previews, setPreviews] = useState([]);
    const [transformationFiles, setTransformationFiles] = useState([]);
    const [transformationPreviews, setTransformationPreviews] = useState([]);
    const previewUrls = useRef(new Set());
    const navigate = useNavigate();

    useEffect(() => () => previewUrls.current.forEach(URL.revokeObjectURL), []);

    const makePreview = (file) => {
        const url = URL.createObjectURL(file);
        previewUrls.current.add(url);
        return url;
    };

    const clearFieldError = (fieldName) => {
        if (fieldErrors[fieldName]) {
            setFieldErrors(prev => ({ ...prev, [fieldName]: "" }));
        }
    };

    const handleImageChange = (e) => {
        const files = Array.from(e.target.files);
        if (files.length + imageFiles.length > 10) {
            setError("Maximum 10 images allowed");
            return;
        }

        const newPreviews = files.map(makePreview);
        setImageFiles(prev => [...prev, ...files]);
        setPreviews(prev => [...prev, ...newPreviews]);
        clearFieldError("images");
        
        // Reset the input so the same file can be selected again if needed
        e.target.value = null;
    };

    const removeImage = (index) => {
        setImageFiles(imageFiles.filter((_, i) => i !== index));
        // Revoke the URL to avoid memory leaks
        URL.revokeObjectURL(previews[index]);
        previewUrls.current.delete(previews[index]);
        setPreviews(previews.filter((_, i) => i !== index));
    };

    const handlePortfolioFiles = (event) => {
        const selected = Array.from(event.target.files || []);
        if (selected.length + transformationFiles.length > 10) {
            setError("You can add up to 10 transformation photos.");
            event.target.value = "";
            return;
        }
        setTransformationFiles((current) => [...current, ...selected]);
        setTransformationPreviews((current) => [...current, ...selected.map(makePreview)]);
        event.target.value = "";
    };

    const removePortfolioPhoto = (index) => {
        URL.revokeObjectURL(transformationPreviews[index]);
        previewUrls.current.delete(transformationPreviews[index]);
        setTransformationFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
        setTransformationPreviews((current) => current.filter((_, fileIndex) => fileIndex !== index));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const formElements = e.target.elements;
        const name = formElements.name.value.trim();
        const totalSeats = formElements.totalSeats.value.trim();
        const contactNumber = formElements.contactNumber.value.trim();
        const state = formElements.state.value.trim();
        const city = formElements.city.value.trim();
        const pincode = formElements.pincode.value.trim();
        const address = formElements.address.value.trim();
        const openingHours = formElements.openingHours.value.trim();
        const closingHours = formElements.closingHours.value.trim();

        const errors = {};
        if (!name) {
            errors.name = "Salon name is required.";
        }
        if (!totalSeats || Number(totalSeats) < 1) {
            errors.totalSeats = "Total chairs must be at least 1.";
        }
        if (!contactNumber) {
            errors.contactNumber = "Contact phone number is required.";
        } else if (!/^\d{10}$/.test(contactNumber)) {
            errors.contactNumber = "Enter exactly 10 digits.";
        }
        if (!state) {
            errors.state = "Please select a state.";
        }
        if (!city) {
            errors.city = "Please enter your city.";
        }
        if (!pincode) {
            errors.pincode = "Please enter a pincode.";
        } else if (!/^\d{6}$/.test(pincode)) {
            errors.pincode = "Please enter a valid 6-digit pincode.";
        }
        if (!address) {
            errors.address = "Street address is required.";
        }
        if (!openingHours) {
            errors.openingHours = "Opening time is required.";
        }
        if (!closingHours) {
            errors.closingHours = "Closing time is required.";
        }
        if (imageFiles.length === 0) {
            errors.images = "Please upload at least one salon photo.";
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        setFieldErrors({});
        setLoading(true);

        const formData = new FormData();
        formData.append("name", name);
        formData.append("city", city);
        formData.append("state", state);
        formData.append("pincode", pincode);
        formData.append("description", formElements.description.value.trim());
        formData.append("address", address);
        formData.append("openingHours", openingHours);
        formData.append("closingHours", closingHours);
        formData.append("totalSeats", totalSeats);
        formData.append("contactNumber", `+91${contactNumber}`);

        imageFiles.forEach(file => {
            formData.append("images", file);
        });
        transformationFiles.forEach((file) => formData.append("transformationPhotos", file));

        try {
            const response = await axiosInstance.post("/salons/register", formData, {
                withCredentials: true,
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });

            if (response.status === 200 || response.status === 201) {
                navigate("/home");
            } else {
                setError(response.data.message || "Failed to register salon");
            }
        } catch (err) {
            setError(err.response?.data?.message || "Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="font-sans pb-20 w-full">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
                <div className="mb-6">
                    <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight mb-4">Register Your Salon</h2>
                    <p className="text-gray-500 max-w-xl leading-relaxed">Tell us about your business to get started.</p>
                </div>

                {error && (
                    <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm mb-8 border border-red-100">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-6">
                    {/* Basic Info Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 flex items-center">
                            <Store className="mr-2 text-[#D4AF37]" size={20} />
                            Basic Information
                        </h3>
                        
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Salon Name</label>
                            <input
                                name="name"
                                type="text"
                                placeholder="Enter salon name"
                                onChange={() => clearFieldError("name")}
                                className={`w-full border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all ${
                                    fieldErrors.name
                                        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                        : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                }`}
                            />
                            {fieldErrors.name && (
                                <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.name}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                            <textarea
                                name="description"
                                rows="3"
                                placeholder="A brief description of your salon and services..."
                                className="w-full border border-gray-200 rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/20 focus:border-[#D4AF37] transition-all"
                            ></textarea>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Total Chairs / Styling Stations</label>
                            <input
                                name="totalSeats"
                                type="number"
                                min="1"
                                defaultValue="6"
                                onChange={() => clearFieldError("totalSeats")}
                                className={`w-full border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all ${
                                    fieldErrors.totalSeats
                                        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                        : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                }`}
                            />
                            {fieldErrors.totalSeats && (
                                <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.totalSeats}</p>
                            )}
                            <p className="text-xs text-gray-400 mt-2 italic">How many people can you serve at once?</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Business Phone Number</label>
                            <div className="flex overflow-hidden rounded-xl border border-gray-200 focus-within:border-[#D4AF37] focus-within:ring-2 focus-within:ring-[#D4AF37]/20">
                                <span className="flex items-center gap-2 bg-gray-50 px-3.5 text-sm font-medium text-gray-600 border-r border-gray-200">
                                    <Phone size={16} /> +91
                                </span>
                                <input
                                    name="contactNumber"
                                    type="tel"
                                    inputMode="numeric"
                                    maxLength={10}
                                    placeholder="Enter 10-digit mobile number"
                                    onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, "").slice(0, 10); }}
                                    onChange={() => clearFieldError("contactNumber")}
                                    className={`min-w-0 flex-1 p-3.5 text-gray-800 focus:outline-none ${
                                        fieldErrors.contactNumber
                                            ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                            : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                    }`}
                                />
                            </div>
                            {fieldErrors.contactNumber && (
                                <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.contactNumber}</p>
                            )}
                        </div>
                    </div>

                    {/* Location Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 flex items-center">
                            <MapPin className="mr-2 text-[#D4AF37]" size={20} />
                            Location & Address
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                                <select 
                                    name="state"
                                    onChange={() => clearFieldError("state")}
                                    className={`w-full bg-white border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all appearance-none cursor-pointer ${
                                        fieldErrors.state
                                            ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                            : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                    }`}
                                    style={{
                                        backgroundImage: "url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%231A1A1A%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')",
                                        backgroundRepeat: 'no-repeat',
                                        backgroundPosition: 'right 1.25rem top 50%',
                                        backgroundSize: '0.65rem auto',
                                        paddingRight: '2.5rem'
                                    }}
                                >
                                    <option value="">Select State</option>
                                    {INDIAN_STATES_AND_UTS.map((st) => (
                                        <option key={st} value={st}>{st}</option>
                                    ))}
                                </select>
                                {fieldErrors.state && (
                                    <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.state}</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                                <input
                                    name="city"
                                    type="text"
                                    placeholder="Enter your city"
                                    onChange={() => clearFieldError("city")}
                                    className={`w-full border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all ${
                                        fieldErrors.city
                                            ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                            : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                    }`}
                                />
                                {fieldErrors.city && (
                                    <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.city}</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Pincode / Zip Code</label>
                                <input
                                    name="pincode"
                                    type="text"
                                    placeholder="e.g., 400053"
                                    onChange={() => clearFieldError("pincode")}
                                    className={`w-full border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all ${
                                        fieldErrors.pincode
                                            ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                            : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                    }`}
                                />
                                {fieldErrors.pincode && (
                                    <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.pincode}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Full Address</label>
                            <input
                                    name="address"
                                type="text"
                                placeholder="Enter complete salon address"
                                onChange={() => clearFieldError("address")}
                                className={`w-full border rounded-lg p-3.5 text-gray-800 focus:outline-none focus:ring-2 transition-all ${
                                    fieldErrors.address
                                        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                                        : "border-gray-200 focus:border-[#D4AF37] focus:ring-[#D4AF37]/20"
                                }`}
                            />
                            {fieldErrors.address && (
                                <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.address}</p>
                            )}
                        </div>
                    </div>

                    {/* Hours Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 flex items-center">
                            <Clock className="mr-2 text-[#D4AF37]" size={20} />
                            Operating Hours
                        </h3>

                        <div className="grid grid-cols-2 gap-2 sm:gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Opening Time</label>
                                <div className={`flex rounded-lg border overflow-hidden focus-within:ring-2 transition-all bg-white ${
                                    fieldErrors.openingHours
                                        ? "border-red-500 focus-within:border-red-500 focus-within:ring-red-500/20"
                                        : "border-gray-200 focus-within:border-[#D4AF37] focus-within:ring-[#D4AF37]/20"
                                }`}>
                                    <input
                                        type="text"
                                        placeholder="9:00"
                                        value={openingTimeVal}
                                        onChange={(e) => {
                                            setOpeningTimeVal(e.target.value.replace(/\s*(AM|PM)/i, ''));
                                            clearFieldError("openingHours");
                                        }}
                                        className="w-full px-2.5 sm:px-3.5 py-2 sm:py-3.5 text-gray-800 bg-transparent focus:outline-none text-xs sm:text-sm min-w-0"
                                    />
                                    <input type="hidden" name="openingHours" value={openingTimeVal.trim() ? `${openingTimeVal.trim()} ${openingPeriod}` : ""} />
                                    <div className="flex border-l border-gray-200 p-1 bg-gray-50 items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setOpeningPeriod("AM")}
                                            className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold rounded transition-colors ${
                                                openingPeriod === "AM" 
                                                    ? "bg-[#D4AF37] text-white shadow-xs" 
                                                    : "text-gray-600 hover:bg-gray-200"
                                            }`}
                                        >
                                            AM
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setOpeningPeriod("PM")}
                                            className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold rounded transition-colors ${
                                                openingPeriod === "PM" 
                                                    ? "bg-[#D4AF37] text-white shadow-xs" 
                                                    : "text-gray-600 hover:bg-gray-200"
                                            }`}
                                        >
                                            PM
                                        </button>
                                    </div>
                                </div>
                                {fieldErrors.openingHours && (
                                    <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.openingHours}</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Closing Time</label>
                                <div className={`flex rounded-lg border overflow-hidden focus-within:ring-2 transition-all bg-white ${
                                    fieldErrors.closingHours
                                        ? "border-red-500 focus-within:border-red-500 focus-within:ring-red-500/20"
                                        : "border-gray-200 focus-within:border-[#D4AF37] focus-within:ring-[#D4AF37]/20"
                                }`}>
                                    <input
                                        type="text"
                                        placeholder="8:00"
                                        value={closingTimeVal}
                                        onChange={(e) => {
                                            setClosingTimeVal(e.target.value.replace(/\s*(AM|PM)/i, ''));
                                            clearFieldError("closingHours");
                                        }}
                                        className="w-full px-2.5 sm:px-3.5 py-2 sm:py-3.5 text-gray-800 bg-transparent focus:outline-none text-xs sm:text-sm min-w-0"
                                    />
                                    <input type="hidden" name="closingHours" value={closingTimeVal.trim() ? `${closingTimeVal.trim()} ${closingPeriod}` : ""} />
                                    <div className="flex border-l border-gray-200 p-1 bg-gray-50 items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setClosingPeriod("AM")}
                                            className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold rounded transition-colors ${
                                                closingPeriod === "AM" 
                                                    ? "bg-[#D4AF37] text-white shadow-xs" 
                                                    : "text-gray-600 hover:bg-gray-200"
                                            }`}
                                        >
                                            AM
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setClosingPeriod("PM")}
                                            className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold rounded transition-colors ${
                                                closingPeriod === "PM" 
                                                    ? "bg-[#D4AF37] text-white shadow-xs" 
                                                    : "text-gray-600 hover:bg-gray-200"
                                            }`}
                                        >
                                            PM
                                        </button>
                                    </div>
                                </div>
                                {fieldErrors.closingHours && (
                                    <p className="text-xs text-red-600 mt-1.5 font-medium">{fieldErrors.closingHours}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Images Section */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-semibold text-gray-800 flex items-center">
                                <Camera className="mr-2 text-[#D4AF37]" size={20} />
                                Salon Images
                            </h3>
                            <span className="text-xs text-gray-400">{imageFiles.length}/10 images selected</span>
                        </div>

                        <div className="relative">
                            <input
                                type="file"
                                id="salon-images"
                                multiple
                                accept="image/*"
                                onChange={handleImageChange}
                                className="hidden"
                            />
                            <label
                                htmlFor="salon-images"
                                className={`flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer hover:border-[#D4AF37] hover:bg-gray-50 transition-all group ${
                                    fieldErrors.images ? "border-red-500 bg-red-50/20" : "border-gray-200"
                                }`}
                            >
                                <div className="bg-gray-100 p-3 rounded-full text-gray-400 group-hover:bg-[#D4AF37]/10 group-hover:text-[#D4AF37] transition-colors mb-2">
                                    <Plus size={24} />
                                </div>
                                <span className="text-sm font-medium text-gray-500 group-hover:text-gray-700">Click to upload salon photos</span>
                                <span className="text-xs text-gray-400 mt-1">PNG, JPG or WebP (Max 5MB each)</span>
                            </label>
                        </div>
                        {fieldErrors.images && (
                            <p className="text-xs text-red-600 mt-2 font-medium">{fieldErrors.images}</p>
                        )}

                        {previews.length > 0 && (
                            <div className="grid grid-cols-3 gap-4 mt-6">
                                {previews.map((url, index) => (
                                    <div key={index} className="relative group rounded-xl overflow-hidden aspect-video border border-gray-100 shadow-sm">
                                        <img src={url} alt={`Preview ${index}`} className="w-full h-full object-cover" />
                                        <button
                                            type="button"
                                            onClick={() => removeImage(index)}
                                            className="absolute top-2 right-2 bg-black/50 text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Transformation gallery */}
                    <div className="bg-white p-3.5 sm:p-5 md:p-6 rounded-xl shadow-sm border border-gray-100 space-y-4">
                        <div>
                            <h3 className="text-base sm:text-lg font-medium sm:font-semibold text-gray-800">Transformation Gallery</h3>
                            <p className="mt-1 text-xs sm:text-sm text-gray-600">Add before-and-after photos and hairstyle pictures. They will be shown in the Our Work section of your salon page.</p>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-medium text-gray-700">{transformationFiles.length}/10 photos</span>
                            <label className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 py-2 text-xs sm:text-sm font-medium text-gray-600 cursor-pointer hover:border-[#D4AF37]">
                                <Plus size={16} /> Add Transformation Photos
                                <input type="file" accept="image/*" multiple className="sr-only" onChange={handlePortfolioFiles} />
                            </label>
                        </div>
                        {transformationPreviews.length > 0 && <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                            {transformationPreviews.map((url, index) => <div key={url} className="relative aspect-square overflow-hidden rounded-lg border border-gray-100 shadow-sm">
                                <img src={url} alt={`Transformation preview ${index + 1}`} className="h-full w-full object-cover" />
                                <button type="button" onClick={() => removePortfolioPhoto(index)} aria-label={`Remove transformation photo ${index + 1}`} className="absolute right-1.5 top-1.5 inline-flex items-center justify-center rounded-full bg-black/65 p-1.5 text-white hover:bg-red-600"><X size={14} /></button>
                            </div>)}
                        </div>}
                    </div>

                    <div className="flex justify-center mt-8 mb-12">
                        <button type="submit" disabled={loading} className="w-full max-w-md py-3.5 px-6 bg-[#1a1a1a] text-white font-semibold rounded-xl shadow-lg hover:bg-black transition-all disabled:opacity-50">
                            {loading ? "Registering your business..." : "Complete Registration"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
