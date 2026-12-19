import type { StateCreator } from 'zustand'
import type { GameState, NetworkSlice, Operation, Store } from '../types'
import { money, totalStock } from '../helpers'

const stockSnapshot = (store: Store) => Object.fromEntries(store.products.map((product) => [product.id, product.stock]))

export const createNetworkSlice: StateCreator<GameState, [], [], NetworkSlice> = (set, get) => ({
  wholesalePurchase: (productId, quantity) => {
    const state = get()
    if (state.shiftPhase === 'open') return 'Оптовые закупки доступны только между сменами.'
    const headquarters = state.stores.find((store) => store.stage === 'network')
    if (!headquarters) return 'Оптовые закупки доступны только торговой сети.'
    if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
    const product = headquarters.products.find((item) => item.id === productId)
    if (!product) return 'Товар не найден в ассортименте сети.'
    const usedCapacity = Object.values(state.centralWarehouse).reduce((sum, stock) => sum + stock, 0)
    const freeCapacity = state.warehouseCapacity - usedCapacity
    if (quantity > freeCapacity) return `На центральном складе осталось место только для ${Math.max(0, freeCapacity)} шт.`
    const cost = Math.round(quantity * product.buyPrice * 0.8)
    if (headquarters.cash < cost) return `Не хватает средств: оптовая партия стоит ${money(cost)}, в кассе ${money(headquarters.cash)}.`
    const warehouseBefore = { ...state.centralWarehouse }
    const warehouseAfter = { ...warehouseBefore, [productId]: (warehouseBefore[productId] ?? 0) + quantity }
    const warehouseCostsAfter = { ...state.centralWarehouseCosts, [productId]: (state.centralWarehouseCosts[productId] ?? 0) + cost }
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'wholesale',
      storeId: headquarters.id,
      storeName: headquarters.name,
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Оптовая закупка на центральный склад: ${product.name} (скидка 20%)`,
      items: [{ productId, name: product.name, quantity, amount: cost }],
      revenue: 0,
      cost,
      cashBefore: headquarters.cash,
      cashAfter: headquarters.cash - cost,
      stockBefore: warehouseBefore,
      stockAfter: warehouseAfter,
      warehouseBefore,
      warehouseAfter,
    }
    set({
      centralWarehouse: warehouseAfter,
      centralWarehouseCosts: warehouseCostsAfter,
      stores: state.stores.map((store) => store.id === headquarters.id ? { ...store, cash: store.cash - cost } : store),
      operations: [operation, ...state.operations],
    })
    return `Закуплено ${quantity} шт. «${product.name}» оптом со скидкой 20%.`
  },
  transferFromWarehouse: (productId, quantity) => {
    const state = get()
    if (state.shiftPhase === 'open') return 'Перемещать товары можно только между сменами.'
    const destination = state.stores.find((store) => store.id === state.activeStoreId)
    if (!destination || destination.stage !== 'network') return 'Центральный склад доступен только торговой сети.'
    if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
    const product = destination.products.find((item) => item.id === productId)
    if (!product) return 'Товар не найден в ассортименте точки.'
    const available = state.centralWarehouse[productId] ?? 0
    if (quantity > available) return `На центральном складе доступно только ${available} шт.`
    const freeCapacity = destination.stockCapacity - totalStock(destination.products)
    if (quantity > freeCapacity) return `В точке осталось место только для ${freeCapacity} шт.`
    const unitCost = available > 0 ? (state.centralWarehouseCosts[productId] ?? 0) / available : product.buyPrice
    const inventoryValueMoved = Math.round(unitCost * quantity)
    const products = destination.products.map((item) => item.id === productId ? { ...item, stock: item.stock + quantity } : item)
    const inventoryCosts = { ...destination.inventoryCosts, [productId]: (destination.inventoryCosts[productId] ?? 0) + inventoryValueMoved }
    const warehouseBefore = { ...state.centralWarehouse }
    const warehouseAfter = { ...warehouseBefore, [productId]: available - quantity }
    const warehouseCostsAfter = {
      ...state.centralWarehouseCosts,
      [productId]: Math.max(0, (state.centralWarehouseCosts[productId] ?? 0) - inventoryValueMoved),
    }
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'transfer',
      storeId: destination.id,
      storeName: destination.name,
      relatedStoreName: 'Центральный склад',
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Перемещение со склада: ${product.name}`,
      items: [{ productId, name: product.name, quantity, amount: 0 }],
      revenue: 0,
      cost: 0,
      cashBefore: destination.cash,
      cashAfter: destination.cash,
      stockBefore: stockSnapshot(destination),
      stockAfter: Object.fromEntries(products.map((item) => [item.id, item.stock])),
      warehouseBefore,
      warehouseAfter,
      inventoryValueMoved,
    }
    set({
      centralWarehouse: warehouseAfter,
      centralWarehouseCosts: warehouseCostsAfter,
      stores: state.stores.map((store) => store.id === destination.id ? { ...store, products, inventoryCosts } : store),
      operations: [operation, ...state.operations],
    })
    return `Перемещено ${quantity} шт. «${product.name}» в ${destination.name}.`
  },
  transferBetweenStores: (productId, quantity, destinationId) => {
    const state = get()
    if (state.shiftPhase === 'open') return 'Перемещать товары можно только между сменами.'
    const source = state.stores.find((store) => store.id === state.activeStoreId)
    const destination = state.stores.find((store) => store.id === destinationId)
    if (!source || source.stage !== 'network' || !destination) return 'Перемещение доступно только между магазинами сети.'
    if (source.id === destination.id) return 'Выберите другой магазин назначения.'
    if (!Number.isInteger(quantity) || quantity < 1) return 'Количество должно быть целым числом больше нуля.'
    const sourceProduct = source.products.find((product) => product.id === productId)
    const destinationProduct = destination.products.find((product) => product.id === productId)
    if (!sourceProduct || !destinationProduct) return 'Товар недоступен в одном из магазинов.'
    if (sourceProduct.stock < quantity) return `В магазине отправления только ${sourceProduct.stock} шт.`
    const freeCapacity = destination.stockCapacity - totalStock(destination.products)
    if (quantity > freeCapacity) return `В магазине назначения осталось место только для ${freeCapacity} шт.`
    const unitCost = sourceProduct.stock > 0 ? (source.inventoryCosts[productId] ?? 0) / sourceProduct.stock : sourceProduct.buyPrice
    const valueMoved = Math.round(unitCost * quantity)
    const sourceProducts = source.products.map((product) => product.id === productId ? { ...product, stock: product.stock - quantity } : product)
    const destinationProducts = destination.products.map((product) => product.id === productId ? { ...product, stock: product.stock + quantity } : product)
    const sourceInventoryCosts = { ...source.inventoryCosts, [productId]: Math.max(0, (source.inventoryCosts[productId] ?? 0) - valueMoved) }
    const destinationInventoryCosts = { ...destination.inventoryCosts, [productId]: (destination.inventoryCosts[productId] ?? 0) + valueMoved }
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'transfer',
      storeId: source.id,
      storeName: source.name,
      relatedStoreId: destination.id,
      relatedStoreName: destination.name,
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Перемещение товара в ${destination.name}: ${sourceProduct.name}`,
      items: [{ productId, name: sourceProduct.name, quantity, amount: 0 }],
      revenue: 0,
      cost: 0,
      cashBefore: source.cash,
      cashAfter: source.cash,
      stockBefore: stockSnapshot(source),
      stockAfter: Object.fromEntries(sourceProducts.map((product) => [product.id, product.stock])),
      relatedStockBefore: stockSnapshot(destination),
      relatedStockAfter: Object.fromEntries(destinationProducts.map((product) => [product.id, product.stock])),
      inventoryValueMoved: valueMoved,
    }
    set({
      stores: state.stores.map((store) => store.id === source.id
        ? { ...store, products: sourceProducts, inventoryCosts: sourceInventoryCosts }
        : store.id === destination.id ? { ...store, products: destinationProducts, inventoryCosts: destinationInventoryCosts } : store),
      operations: [operation, ...state.operations],
    })
    return `Перемещено ${quantity} шт. «${sourceProduct.name}» в ${destination.name}.`
  },
  fundOutlet: (destinationId, amount) => {
    const state = get()
    if (state.shiftPhase === 'open') return 'Переводить деньги можно только между сменами.'
    const source = state.stores.find((store) => store.stage === 'network')
    const destination = state.stores.find((store) => store.id === destinationId)
    if (!source || !destination) return 'Перевод средств доступен только между магазинами сети.'
    if (source.id === destination.id) return 'Выберите другой магазин для перевода.'
    if (!Number.isFinite(amount) || amount <= 0) return 'Введите сумму больше нуля.'
    if (source.cash < amount) return `В кассе управляющего магазина только ${money(source.cash)}.`
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'funding',
      storeId: source.id,
      storeName: source.name,
      relatedStoreId: destination.id,
      relatedStoreName: destination.name,
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Перевод оборотных средств в ${destination.name}`,
      items: [],
      revenue: 0,
      cost: 0,
      cashBefore: source.cash,
      cashAfter: source.cash - amount,
      relatedCashBefore: destination.cash,
      relatedCashAfter: destination.cash + amount,
      stockBefore: stockSnapshot(source),
      stockAfter: stockSnapshot(source),
    }
    set({
      stores: state.stores.map((store) => store.id === source.id
        ? { ...store, cash: store.cash - amount }
        : store.id === destination.id ? { ...store, cash: store.cash + amount } : store),
      operations: [operation, ...state.operations],
    })
    return `${money(amount)} переведено в ${destination.name}.`
  },
  openOutlet: () => {
    const state = get()
    if (state.shiftPhase === 'open') return 'Открывать новые магазины можно только между сменами.'
    const headquarters = state.stores.find((store) => store.stage === 'network')
    if (!headquarters) return 'Новые магазины доступны после создания торговой сети.'
    if (state.stores.length >= 5) return 'В сети уже работают пять магазинов — это предел.'
    const cost = 45000
    if (headquarters.cash < cost) return `Для открытия магазина нужно ${money(cost)} в кассе управляющего магазина.`
    const products = headquarters.products.map((product) => ({ ...product, stock: 0 }))
    const outlet: Store = {
      ...headquarters,
      id: `store-${crypto.randomUUID()}`,
      name: `Магазин сети · ${state.stores.length + 1}`,
      cash: 0,
      withdrawn: 0,
      products,
      inventoryCosts: Object.fromEntries(products.map((product) => [product.id, 0])),
      staff: { cashier: 0, manager: 0 },
      wageDebt: 0,
      rentDebt: 0,
      localAdsEnabled: false,
      stageUpgrades: { kiosk: 0, store: 0, network: 0 },
    }
    const operation: Operation = {
      id: crypto.randomUUID(),
      type: 'outlet',
      storeId: headquarters.id,
      storeName: headquarters.name,
      relatedStoreId: outlet.id,
      relatedStoreName: outlet.name,
      day: state.day,
      createdAt: new Date().toISOString(),
      description: `Открыт новый магазин сети: ${outlet.name}`,
      items: [],
      revenue: 0,
      cost,
      cashBefore: headquarters.cash,
      cashAfter: headquarters.cash - cost,
      stockBefore: stockSnapshot(headquarters),
      stockAfter: stockSnapshot(headquarters),
    }
    set({
      stores: [...state.stores.map((store) => store.id === headquarters.id ? { ...store, cash: store.cash - cost } : store), outlet],
      operations: [operation, ...state.operations],
    })
    return `Открыт ${outlet.name}. Пополните его кассу и товары перед первой сменой.`
  },
})
