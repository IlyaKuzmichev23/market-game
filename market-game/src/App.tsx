import { useState } from 'react'
import { ArrowLeftRight, BarChart3, Bell, Box, ChevronRight, CircleDollarSign, History, LayoutDashboard, LockKeyhole, Megaphone, PackagePlus, Search, Settings2, Store as StoreIcon, TrendingUp, UserRoundMinus, UserRoundPlus, Users, WalletCards, Warehouse, X, Zap } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getDailyRent, getExpansionReadiness, getPriceDemandMultiplier, useGameStore } from './store'
import type { Operation } from './store'
import './App.css'

function App() {
  const [tab, setTab] = useState<'dashboard' | 'products' | 'operations' | 'development'>('dashboard')
  const [notice, setNotice] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [search, setSearch] = useState('')
  const [operationFilter, setOperationFilter] = useState<'all' | Operation['type']>('all')
  const [selectedOperation, setSelectedOperation] = useState<Operation | null>(null)
  const [purchaseQuantities, setPurchaseQuantities] = useState<Record<string, number>>({})
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({})
  const [unlockedNotice, setUnlockedNotice] = useState('')
  const [logisticsQuantities, setLogisticsQuantities] = useState<Record<string, number>>({})
  const [logisticsTargetId, setLogisticsTargetId] = useState('')
  const [logisticsProductId, setLogisticsProductId] = useState('')
  const [fundingAmount, setFundingAmount] = useState('10000')
  const state = useGameStore()
  const [autoDraft, setAutoDraft] = useState(() => ({
    enabled: state.automationEnabled,
    threshold: state.autoThreshold,
    quantity: state.autoQuantity,
  }))
  const store = state.stores.find((item) => item.id === state.activeStoreId)!
  const getSaleCost = (operation: Operation, operationStore = store) => {
    if (operation.type !== 'sale') return 0
    return operation.cost || operation.items.reduce((sum, item) => {
      const product = operationStore.products.find((entry) => entry.id === item.productId)
      return sum + item.quantity * (product?.buyPrice ?? 0)
    }, 0)
  }

  const notify = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3000)
  }

  const periodOperations = state.operations.filter((operation) => operation.storeId === store.id)
  const todayOperations = periodOperations.filter((operation) => operation.day === state.day)
  const customersToday = todayOperations.filter((operation) => operation.type === 'sale').length
  const revenue = periodOperations.reduce((sum, operation) => sum + operation.revenue, 0)
  const costOfGoodsSold = periodOperations.reduce((sum, operation) => sum + getSaleCost(operation), 0)
  const operatingCosts = periodOperations.reduce((sum, operation) =>
    sum + (['expansion', 'wage', 'rent', 'advertising', 'upgrade', 'outlet'].includes(operation.type) ? operation.cost : 0), 0)
  const profit = revenue - costOfGoodsSold - operatingCosts
  const stockValue = Object.values(store.inventoryCosts).reduce((sum, value) => sum + value, 0)
  const expansionReadiness = getExpansionReadiness(store, state.operations, state.day)
  const stageIndex = store.stage === 'kiosk' ? 0 : store.stage === 'store' ? 1 : 2
  const nextUpgradeCost = expansionReadiness.cost
  const dailyWages = store.staff.cashier * 120 + store.staff.manager * 400
  const dailyRent = getDailyRent(store)
  const internalUpgradeCost = [2500, 8000, 20000][stageIndex] * (store.stageUpgrades[store.stage] + 1)
  const internalUpgradeLevel = store.stageUpgrades[store.stage]
  const targetStore = state.stores.find((item) => item.id === logisticsTargetId && item.id !== store.id) ??
    state.stores.find((item) => item.id !== store.id)
  const performance = state.stores.map((outlet) => {
    const outletOperations = state.operations.filter((operation) => operation.storeId === outlet.id)
    const outletRevenue = outletOperations.reduce((sum, operation) => sum + operation.revenue, 0)
    const outletCosts = outletOperations.reduce((sum, operation) =>
      sum + (['expansion', 'wage', 'rent', 'advertising', 'upgrade', 'outlet'].includes(operation.type) ? operation.cost : 0), 0)
    const outletCostOfGoods = outletOperations.reduce((sum, operation) => sum + getSaleCost(operation, outlet), 0)
    return {
      store: outlet,
      revenue: outletRevenue,
      profit: outletRevenue - outletCostOfGoods - outletCosts,
      wages: outletOperations.reduce((sum, operation) => sum + (operation.type === 'wage' ? operation.cost : 0), 0),
      stockValue: Object.values(outlet.inventoryCosts).reduce((sum, value) => sum + value, 0),
    }
  })
  const productAnalytics = store.products.map((product) => {
    const sales = periodOperations.filter((operation) => operation.type === 'sale' && operation.items.some((item) => item.productId === product.id))
    const quantity = sales.reduce((sum, operation) => sum + operation.items.filter((item) => item.productId === product.id).reduce((itemSum, item) => itemSum + item.quantity, 0), 0)
    const productRevenue = sales.reduce((sum, operation) => sum + operation.items.filter((item) => item.productId === product.id).reduce((itemSum, item) => itemSum + item.amount, 0), 0)
    const productCost = sales.reduce((sum, operation) => {
      const item = operation.items.find((entry) => entry.productId === product.id)
      return sum + (item ? (operation.cost || item.quantity * product.buyPrice) : 0)
    }, 0)
    return { product, quantity, revenue: productRevenue, profit: productRevenue - productCost }
  })

  const firstChartDay = Math.max(1, state.day - 13)
  const chartData = Array.from({ length: state.day - firstChartDay + 1 }, (_, index) => {
    const day = firstChartDay + index
    return {
      day,
      revenue: state.operations
        .filter((operation) => operation.day === day && operation.storeId === state.activeStoreId)
        .reduce((sum, operation) => sum + operation.revenue, 0),
    }
  })

  const stages = [
    { name: 'Ларёк', description: '4 товара · 1 точка · поток покупателей' },
    { name: 'Магазин', description: '8 товаров · сотрудники · реклама' },
    { name: 'Сеть', description: 'Филиалы · склад · оптовые партии' },
  ]
  const filteredOperations = periodOperations.filter((operation) => {
    const matchesType = operationFilter === 'all' || operation.type === operationFilter
    const matchesSearch = search === '' || operation.description.toLowerCase().includes(search.toLowerCase()) ||
      operation.items.some((item) => item.name.toLowerCase().includes(search.toLowerCase()))
    return matchesType && matchesSearch
  })
  const selectedSaleCost = selectedOperation ? getSaleCost(selectedOperation) : 0

  const upgradeBusiness = () => {
    const previousStage = store.stage
    const message = state.expand()
    notify(message)
    const updatedStore = useGameStore.getState().stores.find((item) => item.id === store.id)
    if (updatedStore && updatedStore.stage !== previousStage) {
      setUnlockedNotice(updatedStore.stage === 'store'
        ? 'Открыты расширенный ассортимент, увеличенный склад, сотрудники, автоматические заказы, реклама и аналитика.'
        : 'Открыты филиалы, центральный склад, перемещения, управляющие, оптовые скидки и общая аналитика.')
      window.setTimeout(() => setUnlockedNotice(''), 6500)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><StoreIcon size={21} /></div><div><strong>МАРКЕТ</strong><span>твоё дело</span></div></div>
        <nav>
          <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}><LayoutDashboard size={19} /> Обзор</button>
          <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}><Box size={19} /> Товары</button>
          <button className={tab === 'operations' ? 'active' : ''} onClick={() => setTab('operations')}><History size={19} /> Операции</button>
          <button className={tab === 'development' ? 'active' : ''} onClick={() => setTab('development')}><TrendingUp size={19} /> Развитие</button>
        </nav>
        <div className="day-card"><span>Игровой день</span><strong>{state.day}</strong><div className="day-progress"><i style={{ width: `${((state.day % 7) / 7) * 100}%` }} /></div></div>
      </aside>

      <main>
        <header className="topbar">
          <div><p>ДЕНЬ {state.day} · {store.name}</p><h1>{tab === 'dashboard' ? 'Обзор бизнеса' : tab === 'products' ? 'Товары и склад' : tab === 'operations' ? 'Журнал операций' : 'Развитие сети'}</h1></div>
          <div className="top-actions">
            {state.stores.length > 1 && <select className="store-selector" aria-label="Активная торговая точка" value={store.id} onChange={(event) => { state.selectStore(event.target.value); setPriceDrafts({}) }}>{state.stores.map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}</select>}
            <button className="icon-button" aria-label="Уведомления"><Bell size={19} /><i /></button>
            <div className="cash-pill"><span>Касса точки</span><strong>{store.cash.toLocaleString('ru-RU')} ₽</strong></div>
          </div>
        </header>

        {notice && <div className="toast">{notice}</div>}
        {unlockedNotice && <div className="unlock-banner"><div className="unlock-icon"><Zap size={18} /></div><div><strong>Новый этап открыт!</strong><span>{unlockedNotice}</span></div><button aria-label="Закрыть уведомление" onClick={() => setUnlockedNotice('')}><X size={16} /></button></div>}

        {tab === 'dashboard' && (
          <div className="content">
            <section className="metrics">
              <article><div className="metric-icon green"><CircleDollarSign size={20} /></div><span>Выручка за всё время</span><strong>{revenue.toLocaleString('ru-RU')} ₽</strong><small>Продажи в этом магазине</small></article>
              <article><div className="metric-icon orange"><Box size={20} /></div><span>Стоимость остатков</span><strong>{stockValue.toLocaleString('ru-RU')} ₽</strong><small>{store.products.reduce((sum, product) => sum + product.stock, 0)} / {store.stockCapacity} мест</small></article>
              <article><div className="metric-icon blue"><TrendingUp size={20} /></div><span>Прибыль</span><strong>{profit.toLocaleString('ru-RU')} ₽</strong><small>Продажи − себестоимость − зарплаты, аренда и реклама</small></article>
              <article><div className="metric-icon purple"><Users size={20} /></div><span>Забрал себе</span><strong>{store.withdrawn.toLocaleString('ru-RU')} ₽</strong><small>Не входит в кассу магазина</small></article>
            </section>
            <div className="dashboard-grid">
              <section className="panel store-panel">
                <div className="panel-heading"><div><span>ВАШ МАГАЗИН</span><h2>{store.name}</h2></div><span className="status"><i /> Работает</span></div>
                <div className={`shop-visual ${store.stage}`}>
                  <div className="awning">{store.stage === 'kiosk' ? 'ЛАРЁК' : store.stage === 'store' ? 'МАГАЗИН' : 'СЕТЬ'}</div>
                  <div className="shop-building"><div className="roof" /><div className="window left"><span>🥛</span><span>🍞</span></div><div className="door"><i /><b /></div><div className="window right"><span>☕</span><span>🍎</span></div></div>
                  <div className="people"><i className="person one" /><i className="person two" /><i className="person three" /></div>
                </div>
                <div className="store-actions"><div className="customer-count" title="Поток покупателей зависит от разнообразия товаров и объёма остатков."><Users size={17} /><span>Покупатели сегодня</span><strong>{customersToday}</strong></div><button className="primary" onClick={() => notify(state.generateDay(1))}><Zap size={17} /> Следующий день</button></div>
              </section>
              <section className="panel chart-panel">
                <div className="panel-heading"><div><span>ДИНАМИКА</span><h2>Выручка по дням</h2></div><BarChart3 size={19} /></div>
                <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#df5e39" stopOpacity={0.28}/><stop offset="95%" stopColor="#df5e39" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ece8e1" /><XAxis dataKey="day" tickFormatter={(value) => `Д${value}`} axisLine={false} tickLine={false} tick={{ fill: '#9a948b', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: '#9a948b', fontSize: 11 }} width={38} /><Tooltip formatter={(value) => [`${Number(value).toLocaleString('ru-RU')} ₽`, 'Выручка']} /><Area type="monotone" dataKey="revenue" stroke="#df5e39" strokeWidth={2.5} fill="url(#colorRevenue)" /></AreaChart></ResponsiveContainer></div>
                <div className="chart-footer"><span>Доход сегодня</span><strong>{todayOperations.reduce((sum, item) => sum + item.revenue, 0).toLocaleString('ru-RU')} ₽</strong></div>
              </section>
            </div>
            <div className="bottom-grid">
              <section className="panel"><div className="panel-heading"><div><span>БЫСТРЫЕ ДЕЙСТВИЯ</span><h2>Управление кассой</h2></div></div><div className="withdraw-box"><div><span>Доступно владельцу</span><strong>{store.cash.toLocaleString('ru-RU')} ₽</strong></div><input type="number" min="1" placeholder="Сумма" value={withdrawAmount} onChange={(event) => setWithdrawAmount(event.target.value)} /><button onClick={() => { notify(state.withdraw(Number(withdrawAmount))); setWithdrawAmount('') }}>Забрать себе</button></div></section>
              <section className="panel automation-mini"><div className="panel-heading"><div><span>РАСХОДЫ ТОЧКИ</span><h2>Аренда и команда</h2></div><WalletCards size={18} /></div><p>Аренда: {dailyRent.toLocaleString('ru-RU')} ₽/день · зарплаты: {dailyWages.toLocaleString('ru-RU')} ₽/день{store.rentDebt ? ` · долг по аренде ${store.rentDebt.toLocaleString('ru-RU')} ₽` : ''}{store.wageDebt ? ` · долг по зарплате ${store.wageDebt.toLocaleString('ru-RU')} ₽` : ''}</p><button onClick={() => setTab('development')}>Управлять бизнесом <ChevronRight size={16} /></button></section>
            </div>
            {store.stage !== 'kiosk' && <section className="panel product-analytics">
              <div className="panel-heading"><div><span>РАСШИРЕННАЯ АНАЛИТИКА</span><h2>Вклад ассортимента в результат</h2></div><BarChart3 size={19} /></div>
              <div className="table-panel"><table><thead><tr><th>Товар</th><th>Продано</th><th>Выручка</th><th>Валовая прибыль</th><th>Остаток</th></tr></thead><tbody>
                {productAnalytics.map((entry) => <tr key={entry.product.id}><td>{entry.product.emoji} {entry.product.name}</td><td>{entry.quantity} шт.</td><td>{entry.revenue.toLocaleString('ru-RU')} ₽</td><td className={entry.profit >= 0 ? 'positive' : 'loss-hint'}>{entry.profit.toLocaleString('ru-RU')} ₽</td><td>{entry.product.stock} шт.</td></tr>)}
              </tbody></table></div>
            </section>}
          </div>
        )}

        {tab === 'products' && (
          <div className="content">
            <div className="section-toolbar"><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск товара" /></div><button className="generate-button" onClick={() => notify(state.generateDay(3))}><Zap size={17} /> Сгенерировать 3 дня</button></div>
            <section className="pricing-hint"><strong>Цена влияет на спрос</strong><span>Высокая цена снижает частоту покупок. Цена ниже закупочной увеличивает спрос, но каждая продажа приносит убыток.</span></section>
            <section className="panel table-panel"><table><thead><tr><th>Товар</th><th>Закупка</th><th>Цена продажи</th><th>Остаток</th><th>Спрос</th><th>Закупить</th></tr></thead><tbody>
              {store.products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase())).map((product) => (
                <tr key={product.id}>
                  <td><div className="product-name"><span>{product.emoji}</span><div><strong>{product.name}</strong><small>{product.category}</small></div></div></td>
                  <td>{product.buyPrice} ₽</td>
                  <td><div className="price-control"><div className="price-input"><input aria-label={`Цена продажи: ${product.name}`} type="number" min="1" step="1" value={priceDrafts[product.id] ?? product.sellPrice} onChange={(event) => setPriceDrafts({ ...priceDrafts, [product.id]: event.target.value })} onBlur={() => {
                    const rawPrice = priceDrafts[product.id]
                    if (rawPrice === undefined) return
                    const price = Number(rawPrice)
                    if (!Number.isFinite(price) || price <= 0) {
                      notify('Цена должна быть больше нуля.')
                      setPriceDrafts((drafts) => { const next = { ...drafts }; delete next[product.id]; return next })
                      return
                    }
                    notify(state.setPrice(product.id, price))
                    setPriceDrafts((drafts) => { const next = { ...drafts }; delete next[product.id]; return next })
                  }} /><span>₽</span></div><small className={product.sellPrice < product.buyPrice ? 'loss-hint' : 'margin-hint'}>{product.sellPrice < product.buyPrice ? `−${product.buyPrice - product.sellPrice} ₽/шт.` : `+${product.sellPrice - product.buyPrice} ₽/шт.`}</small></div></td>
                  <td><span className={`stock ${product.stock < 8 ? 'low' : ''}`}>{product.stock} шт.</span></td>
                  <td><span className="demand">{Math.round(product.demand * (state.demandModifiers[product.id] ?? 1) * getPriceDemandMultiplier(product) * 100)}%</span></td>
                  <td><div className="purchase-control"><input type="number" min="1" value={purchaseQuantities[product.id] ?? 10} onChange={(event) => setPurchaseQuantities({ ...purchaseQuantities, [product.id]: Number(event.target.value) })} /><button onClick={() => notify(state.purchase(product.id, purchaseQuantities[product.id] ?? 10))}><PackagePlus size={16} /></button></div></td>
                </tr>
              ))}
            </tbody></table></section>
          </div>
        )}

        {tab === 'operations' && (
          <div className="content">
            <div className="section-toolbar operations-toolbar"><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск операций" /></div><div className="filter-tabs">{(['all', 'sale', 'purchase', 'wholesale', 'transfer', 'staffing', 'wage', 'rent', 'advertising', 'advertisingBlocked', 'automationBlocked', 'funding', 'upgrade', 'outlet', 'withdraw', 'expansion'] as const).map((filter) => <button key={filter} className={operationFilter === filter ? 'active' : ''} onClick={() => setOperationFilter(filter)}>{filter === 'all' ? 'Все' : filter === 'sale' ? 'Продажи' : filter === 'purchase' ? 'Закупки' : filter === 'wholesale' ? 'Опт' : filter === 'transfer' ? 'Перемещения' : filter === 'staffing' ? 'Команда' : filter === 'wage' ? 'Зарплаты' : filter === 'rent' ? 'Аренда' : filter === 'advertising' ? 'Реклама' : filter === 'advertisingBlocked' ? 'Реклама не оплачена' : filter === 'automationBlocked' ? 'Сбои автозаказа' : filter === 'funding' ? 'Переводы' : filter === 'upgrade' ? 'Улучшения' : filter === 'outlet' ? 'Новые точки' : filter === 'withdraw' ? 'Изъятия' : 'Расширение'}</button>)}</div></div>
            <section className="panel table-panel"><table><thead><tr><th>Операция</th><th>День</th><th>Товары</th><th>Сумма</th><th>Касса после</th><th></th></tr></thead><tbody>
              {filteredOperations.map((operation) => {
                const amount = operation.type === 'funding' ? operation.cashBefore - operation.cashAfter : operation.revenue || operation.cost
                const amountText = operation.type === 'transfer' ? `${operation.items.reduce((sum, item) => sum + item.quantity, 0)} шт.` :
                  operation.type === 'staffing' || (operation.type === 'advertising' && amount === 0) || operation.type === 'advertisingBlocked' || operation.type === 'automationBlocked'
                    ? '—'
                    : `${operation.type === 'sale' ? '+' : '−'}${amount.toLocaleString('ru-RU')} ₽`
                const operationSubtext = operation.automation ? 'Автоматизация' : operation.relatedStoreName ?? operation.storeName
                return <tr key={operation.id}><td><div className="operation-name"><span className={`operation-dot ${operation.type}`}>{operation.type === 'sale' ? '+' : operation.type === 'purchase' || operation.type === 'wholesale' ? '−' : operation.type === 'transfer' ? '↔' : operation.type === 'staffing' || operation.type === 'wage' ? '♙' : operation.type === 'advertising' ? '↗' : operation.type === 'withdraw' ? '↗' : '🏪'}</span><div><strong>{operation.description}</strong><small>{operationSubtext}</small></div></div></td><td>День {operation.day}{operation.time ? ` · ${operation.time}` : ''}</td><td>{operation.items.length ? operation.items.map((item) => `${item.name} × ${item.quantity}`).join(', ') : '—'}</td><td><div><strong className={operation.type === 'sale' ? (operation.revenue - getSaleCost(operation) >= 0 ? 'positive' : 'loss-hint') : operation.revenue ? 'positive' : operation.cost || operation.type === 'funding' ? 'negative' : ''}>{amountText}</strong>{operation.type === 'sale' && <small className={(operation.revenue - getSaleCost(operation)) >= 0 ? 'positive' : 'loss-hint'}>Результат: {(operation.revenue - getSaleCost(operation)).toLocaleString('ru-RU')} ₽</small>}</div></td><td>{operation.cashAfter.toLocaleString('ru-RU')} ₽</td><td><button className="row-button" onClick={() => setSelectedOperation(operation)}><ChevronRight size={17} /></button></td></tr>
              })}
            </tbody></table>{!filteredOperations.length && <div className="empty-state">Операций пока нет</div>}</section>
          </div>
        )}

        {tab === 'development' && (
          <div className="content">
            <section className="panel stages-panel">
              <div className="panel-heading"><div><span>ЭТАПЫ РАЗВИТИЯ</span><h2>От ларька к торговой сети</h2></div></div>
              <div className="stages">{stages.map((stage, index) => <div key={stage.name} className={`stage ${index === stageIndex ? 'current' : ''} ${index < stageIndex ? 'done' : ''}`}><div className="stage-number">{index < stageIndex ? '✓' : index + 1}</div><strong>{stage.name}</strong><span>{index === stageIndex ? 'Текущий этап' : stage.description}</span>{index < stages.length - 1 && <ChevronRight className="stage-arrow" size={18} />}</div>)}</div>
              {expansionReadiness.nextStage ? <div className="upgrade-box progression-box">
                <div className="upgrade-details">
                  <strong>{expansionReadiness.nextStage === 'store' ? 'Переход: ларёк → магазин' : 'Переход: магазин → торговая сеть'}</strong>
                  <span>Капитал точки: {store.cash.toLocaleString('ru-RU')} / {nextUpgradeCost.toLocaleString('ru-RU')} ₽</span>
                  <div className="upgrade-progress"><i style={{ width: `${Math.min(100, store.cash / nextUpgradeCost * 100)}%` }} /></div>
                  <small>{store.cash >= nextUpgradeCost ? 'Капитала достаточно' : `Накопите ещё ${(nextUpgradeCost - store.cash).toLocaleString('ru-RU')} ₽`}</small>
                </div>
                <div className="progress-requirements">
                  <div><span>Продажи: {expansionReadiness.salesCompleted}/{expansionReadiness.salesRequired}</span><i><b style={{ width: `${Math.min(100, expansionReadiness.salesCompleted / expansionReadiness.salesRequired * 100)}%` }} /></i></div>
                  <div><span>Прибыль за 3 дня: {Math.max(0, expansionReadiness.profitCompleted).toLocaleString('ru-RU')} / {expansionReadiness.profitRequired.toLocaleString('ru-RU')} ₽</span><i><b style={{ width: `${Math.min(100, Math.max(0, expansionReadiness.profitCompleted) / expansionReadiness.profitRequired * 100)}%` }} /></i></div>
                </div>
                <button disabled={!expansionReadiness.canExpand} onClick={upgradeBusiness}>Улучшить за {nextUpgradeCost.toLocaleString('ru-RU')} ₽</button>
                <p className="upgrade-benefit">{expansionReadiness.nextStage === 'store' ? 'Откроются 4 товара, склад на 180 единиц, наём, зарплаты, автоматизация, реклама и аналитика.' : 'Откроются вторая точка, центральный склад, перемещения, управляющие, оптовая скидка 20% и сравнение точек.'}</p>
              </div> : <div className="expanded-notice"><Zap size={18} /> Максимальный этап: несколько магазинов и единая логистика. Можно развивать сеть внутренними улучшениями.</div>}
            </section>

            <div className="development-grid">
              <section className="panel automation-panel">
                <div className="panel-heading"><div><span>ВНУТРЕННЕЕ УЛУЧШЕНИЕ</span><h2>Склад и торговый зал</h2></div><Warehouse size={18} /></div>
                <p className="system-copy">Уровень {internalUpgradeLevel}/3 на этапе «{stages[stageIndex].name}». Каждое улучшение увеличивает вместимость склада и пропускную способность точки. Стоимость списывается из кассы.</p>
                <div className="upgrade-summary"><span>Вместимость</span><strong>{store.stockCapacity} ед.</strong><span>Уровень улучшения</span><strong>{internalUpgradeLevel}/3</strong></div>
                <button className="save-settings" disabled={internalUpgradeLevel >= 3 || store.cash < internalUpgradeCost} onClick={() => notify(state.buyStageUpgrade())}>{internalUpgradeLevel >= 3 ? 'Улучшения этапа куплены' : `Улучшить за ${internalUpgradeCost.toLocaleString('ru-RU')} ₽`}</button>
                <small className="cost-note">Стоимость относится к улучшению текущего этапа и записывается в журнал.</small>
              </section>

              <section className="panel demand-panel">
                <div className="panel-heading"><div><span>СОТРУДНИКИ И ФОТ</span><h2>Команда точки</h2></div><Users size={18} /></div>
                {store.stage === 'kiosk' ? <div className="locked-feature"><LockKeyhole size={18} /><span>Наём сотрудников откроется на этапе «Магазин».</span></div> : <>
                  <div className="staff-row"><div><strong>Кассиры</strong><span>{store.staff.cashier} · 120 ₽ за игровый день каждый</span></div><div className="staff-actions"><button aria-label="Уволить кассира" disabled={!store.staff.cashier} onClick={() => notify(state.fireEmployee('cashier'))}><UserRoundMinus size={16} /></button><button aria-label="Нанять кассира" disabled={store.staff.cashier >= 5} onClick={() => notify(state.hireEmployee('cashier'))}><UserRoundPlus size={16} /></button></div></div>
                  {store.stage === 'network' && <div className="staff-row"><div><strong>Управляющие</strong><span>{store.staff.manager} · 400 ₽ за игровой день каждый</span></div><div className="staff-actions"><button aria-label="Уволить управляющего" disabled={!store.staff.manager} onClick={() => notify(state.fireEmployee('manager'))}><UserRoundMinus size={16} /></button><button aria-label="Нанять управляющего" disabled={store.staff.manager >= 5} onClick={() => notify(state.hireEmployee('manager'))}><UserRoundPlus size={16} /></button></div></div>}
                  <div className="payroll-summary"><span>Зарплата в день</span><strong>{dailyWages.toLocaleString('ru-RU')} ₽</strong>{store.wageDebt > 0 && <em>Долг по зарплате: {store.wageDebt.toLocaleString('ru-RU')} ₽</em>}</div>
                </>}
                <div className="payroll-summary"><span>Аренда в день</span><strong>{dailyRent.toLocaleString('ru-RU')} ₽</strong>{store.rentDebt > 0 && <em>Долг по аренде: {store.rentDebt.toLocaleString('ru-RU')} ₽</em>}</div>
                <small className="cost-note">В конце дня списывается аренда: 150 ₽ за ларёк, 400 ₽ за магазин и 700 ₽ за каждую точку сети. Неоплаченная сумма становится долгом.</small>
              </section>

              <section className="panel automation-panel">
                <div className="panel-heading"><div><span>АВТОМАТИЗАЦИЯ</span><h2>Заказ при низком остатке</h2></div><Settings2 size={18} /></div>
                {store.stage === 'kiosk' ? <div className="locked-feature"><LockKeyhole size={18} /><span>Автозаказ откроется после расширения ассортимента на этапе «Магазин».</span></div> : <>
                  <label className="switch-row"><div><strong>Включить автозаказ</strong><span>Автозаказ ограничен свободным местом и кассой</span></div><input type="checkbox" checked={autoDraft.enabled} onChange={(event) => setAutoDraft({ ...autoDraft, enabled: event.target.checked })} /></label>
                  <div className="settings-row"><label>Заказать, если остаток ниже<input type="number" min="1" value={autoDraft.threshold} onChange={(event) => setAutoDraft({ ...autoDraft, threshold: Number(event.target.value) })} /><span>шт.</span></label><label>Количество в заказе<input type="number" min="1" value={autoDraft.quantity} onChange={(event) => setAutoDraft({ ...autoDraft, quantity: Number(event.target.value) })} /><span>шт.</span></label></div>
                  <button className="save-settings" onClick={() => { state.setAutomation(autoDraft.enabled, autoDraft.threshold, autoDraft.quantity); notify('Правило автозаказа сохранено для всех точек сети') }}>Сохранить правило</button>
                </>}
              </section>

              <section className="panel demand-panel">
                <div className="panel-heading"><div><span>РЕКЛАМНАЯ КАМПАНИЯ</span><h2>{store.stage === 'network' ? 'Общая реклама сети' : 'Реклама магазина'}</h2></div><Megaphone size={18} /></div>
                {store.stage === 'kiosk' ? <div className="locked-feature"><LockKeyhole size={18} /><span>Реклама и аналитика спроса открываются на этапе «Магазин».</span></div> : store.stage === 'store' ? <>
                  <p className="system-copy">Реклама увеличивает поток покупателей на 25%. Списание 250 ₽ происходит каждый игровой день, только если в кассе достаточно денег.</p>
                  <label className="switch-row"><div><strong>Локальная реклама</strong><span>{store.localAdsEnabled ? '250 ₽ в день' : 'Кампания выключена'}</span></div><input type="checkbox" checked={store.localAdsEnabled} onChange={(event) => notify(state.setLocalAds(event.target.checked))} /></label>
                </> : <>
                  <p className="system-copy">Одна кампания увеличивает спрос во всех магазинах на 25%. Стоимость списывается с управляющей точки: 1 500 ₽ за игровой день, только при наличии средств.</p>
                  <label className="switch-row"><div><strong>Общая реклама сети</strong><span>{state.sharedAdsEnabled ? '1 500 ₽ в день с центральной кассы' : 'Кампания выключена'}</span></div><input type="checkbox" checked={state.sharedAdsEnabled} onChange={(event) => notify(state.setSharedAds(event.target.checked))} /></label>
                </>}
              </section>

              <section className="panel demand-panel">
                <div className="panel-heading"><div><span>АДАПТАЦИЯ СПРОСА</span><h2>На основе продаж</h2></div><TrendingUp size={18} /></div>
                {store.stage === 'kiosk' ? <div className="locked-feature"><LockKeyhole size={18} /><span>Адаптация спроса по истории продаж откроется на этапе «Магазин».</span></div> : <>
                  <p className="system-copy">Изменения влияют только на будущие покупки и не переписывают журнал.</p>
                  <div className="demand-list">{store.products.map((product) => <div key={product.id}><span>{product.emoji} {product.name}</span><strong>×{(state.demandModifiers[product.id] ?? 1).toFixed(2)}</strong></div>)}</div>
                  <div className="demand-actions"><button onClick={() => { state.adaptDemand(); notify('Спрос адаптирован по накопленным продажам') }}>Адаптировать сейчас</button><button onClick={() => { state.resetDemand(); notify('Параметры спроса сброшены') }}>Сбросить</button></div>
                </>}
              </section>
            </div>

            {store.stage === 'network' && <>
              <section className="panel network-panel">
                <div className="panel-heading"><div><span>ЦЕНТРАЛЬНЫЙ СКЛАД</span><h2>Оптовые закупки и отгрузки</h2></div><Warehouse size={19} /></div>
                <p className="system-copy">Оптовая цена — на 20% ниже розничной закупочной. Оплата списывается с центральной точки; перемещения не создают доходов или расходов.</p>
                <div className="warehouse-capacity">Занято: {Object.values(state.centralWarehouse).reduce((sum, amount) => sum + amount, 0)} / {state.warehouseCapacity} единиц · касса центра: {state.stores[0].cash.toLocaleString('ru-RU')} ₽</div>
                <div className="table-panel warehouse-table"><table><thead><tr><th>Товар</th><th>На складе</th><th>Цена оптом</th><th>Партия, шт.</th><th>Действия</th></tr></thead><tbody>
                  {store.products.map((product) => <tr key={product.id}><td>{product.emoji} {product.name}</td><td>{state.centralWarehouse[product.id] ?? 0}</td><td>{Math.round(product.buyPrice * 0.8).toLocaleString('ru-RU')} ₽</td><td><input className="logistics-quantity" type="number" min="1" value={logisticsQuantities[product.id] ?? 10} onChange={(event) => setLogisticsQuantities({ ...logisticsQuantities, [product.id]: Number(event.target.value) })} /></td><td><div className="logistics-actions"><button onClick={() => notify(state.wholesalePurchase(product.id, logisticsQuantities[product.id] ?? 10))}><PackagePlus size={15} /> Опт −20%</button><button disabled={!(state.centralWarehouse[product.id] ?? 0)} onClick={() => notify(state.transferFromWarehouse(product.id, logisticsQuantities[product.id] ?? 10))}><ArrowLeftRight size={15} /> В эту точку</button></div></td></tr>)}
                </tbody></table></div>
                <div className="network-actions">
                  <div><label>Точка-получатель<select value={targetStore?.id ?? ''} onChange={(event) => setLogisticsTargetId(event.target.value)}>{state.stores.filter((outlet) => outlet.id !== store.id).map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}</select></label>
                    <label>Товар для перемещения<select value={logisticsProductId || store.products[0]?.id} onChange={(event) => setLogisticsProductId(event.target.value)}>{store.products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.stock} шт.</option>)}</select></label>
                    <label>Количество<input type="number" min="1" value={logisticsQuantities[logisticsProductId || store.products[0]?.id] ?? 10} onChange={(event) => setLogisticsQuantities({ ...logisticsQuantities, [logisticsProductId || store.products[0]?.id]: Number(event.target.value) })} /></label>
                    <button disabled={!targetStore} onClick={() => targetStore && notify(state.transferBetweenStores(logisticsProductId || store.products[0].id, logisticsQuantities[logisticsProductId || store.products[0].id] ?? 10, targetStore.id))}><ArrowLeftRight size={15} /> Между точками</button>
                  </div>
                  <div><label>Перевод оборотных денег, ₽<input type="number" min="1" value={fundingAmount} onChange={(event) => setFundingAmount(event.target.value)} /></label><button disabled={!targetStore} onClick={() => targetStore && notify(state.fundOutlet(targetStore.id, Number(fundingAmount)))}><WalletCards size={15} /> Пополнить точку</button></div>
                  <div className="open-outlet"><span>Открытие новой точки стоит 45 000 ₽ (списывается с центральной кассы).</span><button disabled={state.stores.length >= 5 || state.stores[0].cash < 45000} onClick={() => notify(state.openOutlet())}>Открыть ещё одну точку</button></div>
                </div>
              </section>

              <section className="panel comparison-panel">
                <div className="panel-heading"><div><span>СРАВНИТЕЛЬНАЯ АНАЛИТИКА</span><h2>Эффективность точек сети</h2></div><BarChart3 size={19} /></div>
                <div className="table-panel"><table><thead><tr><th>Точка</th><th>Выручка</th><th>Прибыль</th><th>Зарплаты</th><th>Остатки</th><th>Касса</th></tr></thead><tbody>{performance.map((outlet) => <tr key={outlet.store.id}><td><strong>{outlet.store.name}</strong></td><td>{outlet.revenue.toLocaleString('ru-RU')} ₽</td><td className={outlet.profit >= 0 ? 'positive' : 'loss-hint'}>{outlet.profit.toLocaleString('ru-RU')} ₽</td><td>{outlet.wages.toLocaleString('ru-RU')} ₽</td><td>{outlet.stockValue.toLocaleString('ru-RU')} ₽</td><td>{outlet.store.cash.toLocaleString('ru-RU')} ₽</td></tr>)}</tbody></table></div>
              </section>
            </>}
            <button className="reset-game" onClick={() => { if (window.confirm('Начать игру заново?')) state.resetGame() }}>Сбросить весь прогресс</button>
          </div>
        )}
      </main>

      {selectedOperation && (
        <div className="modal-backdrop" onMouseDown={() => setSelectedOperation(null)}>
          <div className="modal" onMouseDown={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedOperation(null)}><X size={18} /></button>
            <span className="modal-label">ПОДРОБНОСТИ ОПЕРАЦИИ</span>
            <h2>{selectedOperation.description}</h2>
            <div className="operation-summary"><div><span>До операции</span><strong>{selectedOperation.cashBefore.toLocaleString('ru-RU')} ₽</strong></div><ChevronRight size={18} /><div><span>После операции</span><strong>{selectedOperation.cashAfter.toLocaleString('ru-RU')} ₽</strong></div></div>
            {selectedOperation.type === 'sale' && <div className="sale-breakdown"><div><span>Выручка</span><strong>+{selectedOperation.revenue.toLocaleString('ru-RU')} ₽</strong></div><div><span>Себестоимость проданного</span><strong>−{selectedSaleCost.toLocaleString('ru-RU')} ₽</strong></div><div className={(selectedOperation.revenue - selectedSaleCost) >= 0 ? 'positive' : 'loss-hint'}><span>Результат продажи</span><strong>{(selectedOperation.revenue - selectedSaleCost).toLocaleString('ru-RU')} ₽</strong></div></div>}
            {selectedOperation.type === 'funding' && selectedOperation.relatedCashBefore !== undefined && <div className="sale-breakdown"><div><span>Перевод в {selectedOperation.relatedStoreName}</span><strong>{(selectedOperation.cashBefore - selectedOperation.cashAfter).toLocaleString('ru-RU')} ₽</strong></div><div><span>Касса точки-получателя</span><strong>{selectedOperation.relatedCashBefore.toLocaleString('ru-RU')} → {selectedOperation.relatedCashAfter?.toLocaleString('ru-RU')} ₽</strong></div></div>}
            {selectedOperation.type === 'staffing' && selectedOperation.staffBefore && selectedOperation.staffAfter && <div className="sale-breakdown"><div><span>Кассиры</span><strong>{selectedOperation.staffBefore.cashier} → {selectedOperation.staffAfter.cashier}</strong></div><div><span>Управляющие</span><strong>{selectedOperation.staffBefore.manager} → {selectedOperation.staffAfter.manager}</strong></div></div>}
            {selectedOperation.cost > 0 && selectedOperation.type !== 'sale' && <div className="event-cost"><span>{selectedOperation.type === 'wage' ? 'Начисленная зарплата' : selectedOperation.type === 'rent' ? 'Аренда за игровой день' : selectedOperation.type === 'advertising' ? 'Расходы на рекламу' : selectedOperation.type === 'wholesale' ? 'Оптовая закупка (со скидкой 20%)' : selectedOperation.type === 'purchase' ? 'Расходы на закупку' : 'Стоимость улучшения / расширения'}</span><strong>−{selectedOperation.cost.toLocaleString('ru-RU')} ₽</strong></div>}
            <div className="stock-changes">
              <h3>{selectedOperation.type === 'wholesale' ? 'Остатки центрального склада' : `Остатки: ${selectedOperation.storeName}`}</h3>
              {Object.entries(selectedOperation.stockAfter).map(([id, amount]) => {
                const product = store.products.find((item) => item.id === id)
                const before = selectedOperation.stockBefore[id] ?? 0
                return <div key={id}><span>{product?.emoji} {product?.name ?? id}</span><strong>{before} → {amount}</strong></div>
              })}
            </div>
            {selectedOperation.relatedStockBefore && selectedOperation.relatedStockAfter && <div className="stock-changes related-stock"><h3>Остатки: {selectedOperation.relatedStoreName}</h3>{Object.entries(selectedOperation.relatedStockAfter).map(([id, amount]) => { const product = store.products.find((item) => item.id === id); return <div key={id}><span>{product?.emoji} {product?.name ?? id}</span><strong>{selectedOperation.relatedStockBefore?.[id] ?? 0} → {amount}</strong></div> })}</div>}
            {selectedOperation.warehouseBefore && selectedOperation.warehouseAfter && <div className="stock-changes related-stock"><h3>Центральный склад</h3>{Object.entries(selectedOperation.warehouseAfter).map(([id, amount]) => { const product = store.products.find((item) => item.id === id); const before = selectedOperation.warehouseBefore?.[id] ?? 0; return before !== amount ? <div key={id}><span>{product?.emoji} {product?.name ?? id}</span><strong>{before} → {amount}</strong></div> : null })}</div>}
            {selectedOperation.inventoryValueMoved !== undefined && <div className="event-cost"><span>Перемещённая себестоимость запасов</span><strong>{selectedOperation.inventoryValueMoved.toLocaleString('ru-RU')} ₽</strong></div>}
            <div className="modal-meta"><span>День {selectedOperation.day}</span><span>{selectedOperation.storeName}{selectedOperation.relatedStoreName ? ` → ${selectedOperation.relatedStoreName}` : ''}</span></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
