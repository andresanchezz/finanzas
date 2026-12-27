import type { CategoryType } from '../types/finance';

export const ACCOUNT_COLORS = [
  '#1F6F54', // Verde bosque
  '#235789', // Azul acero
  '#B84A27', // Terracota
  '#8C5A2B', // Cobre
  '#5A4A8A', // Ciruela pizarra
  '#2E6F73', // Petróleo
  '#9E2A3B', // Vino
  '#4A4E54', // Grafito
  '#A56312', // Ámbar ocre
  '#3A6B35', // Oliva
];

export const CATEGORY_COLORS = [
  '#C44536',
  '#2A6F97',
  '#2E7D5B',
  '#B6721A',
  '#6D4C8A',
  '#3A7D7C',
  '#A63A50',
  '#5C6B73',
  '#8A6A2C',
  '#4B6A44',
];

export interface DefaultCategorySeed {
  name: string;
  type: CategoryType;
  color: string;
  subcategories: string[];
}

export const DEFAULT_CATEGORY_SEEDS: DefaultCategorySeed[] = [
  {
    name: 'Comida',
    type: 'expense',
    color: '#C44536',
    subcategories: ['Mercado', 'Restaurantes', 'Café y snacks', 'Domicilios'],
  },
  {
    name: 'Vivienda',
    type: 'expense',
    color: '#2A6F97',
    subcategories: ['Arriendo', 'Servicios públicos', 'Internet y celular', 'Hogar'],
  },
  {
    name: 'Transporte',
    type: 'expense',
    color: '#B6721A',
    subcategories: ['Transporte público', 'Uber / Taxi', 'Gasolina', 'Parqueadero'],
  },
  {
    name: 'Salud',
    type: 'expense',
    color: '#2E7D5B',
    subcategories: ['Farmacia', 'Consultas', 'Gimnasio'],
  },
  {
    name: 'Personal y compras',
    type: 'expense',
    color: '#6D4C8A',
    subcategories: ['Ropa', 'Tecnología', 'Cuidado personal', 'Suscripciones'],
  },
  {
    name: 'Ocio',
    type: 'expense',
    color: '#3A7D7C',
    subcategories: ['Salidas', 'Viajes', 'Streaming'],
  },
  {
    name: 'Otros gastos',
    type: 'expense',
    color: '#5C6B73',
    subcategories: ['Regalos', 'Imprevistos', 'Comisiones'],
  },
  {
    name: 'Sueldo',
    type: 'income',
    color: '#1F6F54',
    subcategories: ['Nómina', 'Prima / Bonos'],
  },
  {
    name: 'Extras',
    type: 'income',
    color: '#235789',
    subcategories: ['Freelance', 'Ventas', 'Reembolsos'],
  },
  {
    name: 'Rendimientos',
    type: 'income',
    color: '#8A6A2C',
    subcategories: ['Intereses', 'Cashback'],
  },
];

export const DEFAULT_USD_RATE = 4200;
