export type category = "Energy" | "Environment" | "Campus";

export interface Item {
    id: number;
    title: string;
    category: category;
    image?: string | null;
    description: string;
    availability: boolean;
}