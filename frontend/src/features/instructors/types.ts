export type Period = "manha" | "tarde" | "noite";

export interface City {
    ibge_code: number;
    name: string;
    uf: string;
}

export interface Availability {
    weekday: number;
    periods: Period[];
}

export type VehicleType = "carro" | "moto";

export type VehicleTransmission = "manual" | "automatico";

export interface Vehicle {
    id?: number;
    type: string;
    brand_model: string;
    year: number;
    transmission: VehicleTransmission;
    dual_control: boolean;
    category: "A" | "B";
}

export type InstructorVehicle = Vehicle & {
    id: number;
    type: VehicleType;
};

export interface VehiclePayload {
    type: VehicleType;
    brand_model: string;
    year: number;
    transmission: VehicleTransmission;
    dual_control: boolean;
}

export interface CategoryVehicleAlert {
    code: "missing_vehicle_for_category";
    category: "A" | "B";
    missing_vehicle_type: VehicleType;
    message: string;
}

export interface InstructorVehiclesResponse {
    items: InstructorVehicle[];
    declared_categories?: ("A" | "B")[];
    category_vehicle_alerts?: CategoryVehicleAlert[];
}

export interface ReviewItem {
    id: number;
    rating: number;
    comment: string | null;
    created_at: string;
    author_name: string;
}

export interface ReviewOut {
    id: number;
    instructor_id: string;
    student_id: string;
    rating: number;
    comment: string | null;
    created_at: string;
    updated_at: string;
}

export interface MyReviewStatus {
    can_review: boolean;
    has_contact: boolean;
    reason: "contact_required" | null;
    review: ReviewOut | null;
}

export interface ReviewPayload {
    rating: number;
    comment: string | null;
}

export interface InstrutorPerfil {
    id: string;
    display_name: string;
    photo_url: string | null;
    bio: string | null;
    training_structure: string | null;
    phone: string | null;
    cities: City[];
    categories: ("A" | "B")[];
    terrains: string[];
    availability: Availability[];
    vehicles: Vehicle[];
    accreditation: {
        status: "aprovado" | "pendente";
        reviewed_at: string | null;
    };
    reviews: { average: number | null; count: number; items: ReviewItem[] };
}

export interface Terrain {
    id: number;
    code: string;
}

export interface CompatibilityTag {
    kind: "city" | "vehicle" | "objective";
    code: string;
    label: string;
}

export interface InstructorCompatibility {
    score: number;
    is_perfect_match: boolean;
    matched_criteria: number;
    total_criteria: number;
    tags: CompatibilityTag[];
}

export interface InstructorCard {
    id: string;
    display_name: string;
    photo_url: string | null;
    cities: City[];
    categories: ("A" | "B")[];
    terrains: string[];
    vehicle_types: string[];
    rating_average: number | null;
    rating_count: number;
    compatibility?: InstructorCompatibility | null;
}

export interface InstructorSearchResult {
    items: InstructorCard[];
    total: number;
    page: number;
    page_size: number;
    default_city: City | null;
    personalized?: boolean;
    has_perfect_match?: boolean | null;
    guidance_message?: string | null;
}
