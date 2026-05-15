export interface ReservationRequestItem {
  productId: string;
  quantity: number;
}

export interface ReserveCartPayload {
  userId: string;
  items: ReservationRequestItem[];
}

export interface CheckoutPayload {
  userId: string;
  reservationId: string;
}

export interface CreateProductPayload {
  name: string;
  totalStock: number;
}

export interface ReserveSuccess {
  reservationId: string;
  userId: string;
  expiresAt: string;
  items: ReservationRequestItem[];
}
