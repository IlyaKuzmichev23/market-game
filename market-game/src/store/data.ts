import type { Product, Store } from './types'

export const initialProducts: Product[] = [
  { id: 'bread', name: 'Хлеб', category: 'Выпечка', buyPrice: 45, sellPrice: 80, referencePrice: 80, stock: 28, emoji: '🍞', demand: 1 },
  { id: 'milk', name: 'Молоко', category: 'Молочное', buyPrice: 68, sellPrice: 115, referencePrice: 115, stock: 20, emoji: '🥛', demand: 1 },
  { id: 'apples', name: 'Яблоки', category: 'Фрукты', buyPrice: 95, sellPrice: 150, referencePrice: 150, stock: 16, emoji: '🍎', demand: 0.9 },
  { id: 'coffee', name: 'Кофе', category: 'Напитки', buyPrice: 280, sellPrice: 420, referencePrice: 420, stock: 10, emoji: '☕', demand: 0.7 },
]

export const expandedProducts: Product[] = [
  { id: 'cheese', name: 'Сыр', category: 'Молочное', buyPrice: 190, sellPrice: 310, referencePrice: 310, stock: 0, emoji: '🧀', demand: 0.65 },
  { id: 'eggs', name: 'Яйца', category: 'Молочное', buyPrice: 110, sellPrice: 175, referencePrice: 175, stock: 0, emoji: '🥚', demand: 0.8 },
  { id: 'juice', name: 'Сок', category: 'Напитки', buyPrice: 85, sellPrice: 145, referencePrice: 145, stock: 0, emoji: '🧃', demand: 0.75 },
  { id: 'pasta', name: 'Макароны', category: 'Бакалея', buyPrice: 72, sellPrice: 125, referencePrice: 125, stock: 0, emoji: '🍝', demand: 0.7 },
]

export const initialStore: Store = {
  id: 'store-1',
  name: 'Ларёк «У дороги»',
  stage: 'kiosk',
  cash: 12000,
  withdrawn: 0,
  products: initialProducts.map((product) => ({ ...product })),
  inventoryCosts: Object.fromEntries(initialProducts.map((product) => [product.id, product.stock * product.buyPrice])),
  stockCapacity: 80,
  staff: { cashier: 0, manager: 0 },
  wageDebt: 0,
  rentDebt: 0,
  localAdsEnabled: false,
  stageUpgrades: { kiosk: 0, store: 0, network: 0 },
}
