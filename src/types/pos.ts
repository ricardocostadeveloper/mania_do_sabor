export type PaymentMethod =
  | "pix"
  | "dinheiro"
  | "cartao_credito"
  | "cartao_debito";

export type OrderStatus =
  | "em_preparo"
  | "pronto"
  | "entregue"
  | "cancelado";

export type UserRole = "admin" | "operador";

export type DishCategory =
  | "prato"
  | "promocao"
  | "novidade"
  | "bebida"
  | "sobremesa";

export type ServingMode = "simples" | "completo" | "unico";

export interface Unit {
  id: string;
  name: string;
  address: string;
  active: boolean;
  created_at: string;
}

export interface AppUser {
  id: string;
  name: string;
  username: string;
  pin_code: string;
  role: UserRole;
  unit_id: string | null;
  active: boolean;
  created_at: string;
}

export interface Meat {
  id: string;
  name: string;
  sort_order: number;
  active: boolean;
}

export interface Garnish {
  id: string;
  name: string;
  extra_price: number;
  sort_order: number;
  active: boolean;
}

export interface Drink {
  id: string;
  name: string;
  price: number;
  sort_order: number;
  active: boolean;
}

export interface Dish {
  id: string;
  dish_number: number;
  name: string;
  category: DishCategory;
  description: string;
  /** Preço único ou preço da versão Simples */
  price: number;
  /** Preço da versão Completo (null quando não há opção Simples/Completo) */
  price_completo: number | null;
  meat_ids: string[];
  /** Guarnições inclusas no Completo (ou padrão do prato) */
  garnish_ids: string[];
  /** Guarnições inclusas no Simples (ex: só Farofa) */
  simples_garnish_ids: string[];
  included_drink_id: string | null;
  image_url: string;
  sort_order: number;
  active: boolean;
}

export interface SelectedGarnish {
  id: string;
  name: string;
  extra_price: number;
}

export interface CartItem {
  tempId: string;
  dish: Dish;
  serving_mode: ServingMode;
  meats: Meat[];
  included_garnishes: SelectedGarnish[];
  removed_garnishes: string[];
  extra_garnishes: SelectedGarnish[];
  included_drink: Drink | null;
  extra_drink: Drink | null;
  doneness: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  item_notes: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  dish_id: string | null;
  dish_number: number | null;
  dish_name: string;
  category: DishCategory;
  serving_mode: ServingMode;
  meat_names: string;
  doneness: string;
  included_drink_name: string | null;
  extra_drink_name: string | null;
  included_garnishes_json: SelectedGarnish[];
  removed_garnishes_json: string[];
  extra_garnishes_json: SelectedGarnish[];
  quantity: number;
  unit_price: number;
  subtotal: number;
  item_notes: string;
}

export interface Order {
  id: string;
  order_number: number;
  unit_id: string | null;
  created_by_name: string;
  customer_name: string;
  payment_method: PaymentMethod;
  cash_received: number | null;
  change_amount: number | null;
  order_status: OrderStatus;
  total_amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface CashSession {
  id: string;
  unit_id: string | null;
  opened_by_name: string;
  status: "aberto" | "fechado";
  opening_amount: number;
  closing_amount: number | null;
  notes: string;
  opened_at: string;
  closed_at: string | null;
}

export interface MenuData {
  dishes: Dish[];
  meats: Meat[];
  garnishes: Garnish[];
  drinks: Drink[];
}

export interface DailyStockItem {
  id: string;
  stock_date: string;
  unit_id: string | null;
  drink_id: string | null;
  dish_id: string | null;
  item_name: string;
  category: "bebida" | "outro";
  initial_qty: number;
  sold_qty: number;
  remaining_qty: number;
  min_alert_qty: number;
  updated_at: string;
}
