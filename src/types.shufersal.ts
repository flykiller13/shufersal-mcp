declare global {
    interface Window {
        ajaxCall: (
            url: string,
            data: string | { quantity: number },
            success: () => void,
            contentType: string | null,
            searchParams: Record<string, string>
        ) => Promise<unknown>;
    }
}

export interface Product {
    name: string;
    code: string;
}

export interface OrderProduct {
    source: string;
    sourceId: string;
    product: Product;
    count: number;
}

export type OrderProductsMap = {
    [key: string]: OrderProduct;
};

export interface SearchResultItem {
    code: string;
    name: string;
    price: number;
    sellingMethod: { code: string };
    weightIncrement?: number | null;
    unitDescription: string;
    brandName: string;
    secondLevelCategory: string;
}

export interface SearchApiResponse {
    results?: SearchResultItem[];
}
