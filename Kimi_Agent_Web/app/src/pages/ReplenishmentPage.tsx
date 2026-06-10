import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { dataEngine } from '../lib/dataEngine';
import { generateReplenishmentRecommendations, type ReplenishmentItem } from '../lib/replenishmentEngine';
import {
  Card, CardHeader, CardTitle, CardContent,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Truck, AlertTriangle, AlertCircle, CheckCircle, RefreshCw,
  Search, X, Loader2, MapPin, Package, Clock, TrendingUp,
  BarChart3, Zap, ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

/* ------------------------------------------------------------------ */
/*  Urgency config                                                    */
/* ------------------------------------------------------------------ */
function getUrgencyConfig(t: Record<string, string>) {
  return {
    critical: {
      color: '#f87171', bg: 'bg-red-500/10', border: 'border-red-500/20',
      icon: AlertTriangle, label: t['urgency_critical'] || '紧急',
      bar: '#f87171', glow: 'shadow-red-500/10',
    },
    high: {
      color: '#fbbf24', bg: 'bg-amber-500/10', border: 'border-amber-500/20',
      icon: AlertCircle, label: t['urgency_high'] || '高优',
      bar: '#fbbf24', glow: 'shadow-amber-500/10',
    },
    medium: {
      color: '#facc15', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20',
      icon: AlertCircle, label: t['urgency_medium'] || '中等',
      bar: '#facc15', glow: 'shadow-yellow-500/10',
    },
    low: {
      color: '#34d399', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20',
      icon: CheckCircle, label: t['urgency_low'] || '常规',
      bar: '#34d399', glow: 'shadow-emerald-500/10',
    },
  } as const;
}

/* ------------------------------------------------------------------ */
/*  Count-up hook                                                     */
/* ------------------------------------------------------------------ */
function useCountUp(target: number, duration = 800) {
  const [value, setValue] = useState(0);
  const prevTarget = useRef(target);
  useEffect(() => {
    if (prevTarget.current === target) return;
    prevTarget.current = target;
    const start = performance.now();
    let raf: number;
    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/* ------------------------------------------------------------------ */
/*  Inline animations                                                 */
/* ------------------------------------------------------------------ */
const AnimStyles = () => (
  <style>{`
    @keyframes slideInUp {
      from { opacity: 0; transform: translateY(12px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes truckSway {
      0%, 100% { transform: rotate(-3deg); }
      50%      { transform: rotate(3deg); }
    }
    .rep-card {
      animation: slideInUp 0.35s ease-out both;
    }
    .truck-sway {
      animation: truckSway 2s ease-in-out infinite;
    }
  `}</style>
);

/* ------------------------------------------------------------------ */
/*  Main component                                                    */
/* ------------------------------------------------------------------ */
export default function ReplenishmentPage() {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState(() => dataEngine.loaded);
  const [items, setItems] = useState<ReplenishmentItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const generatingRef = useRef(false);

  // Filters
  const [customerTypeFilter, setCustomerTypeFilter] = useState<string>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<string[]>(['critical', 'high', 'medium', 'low']);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const _t = t as Record<string, string>;
  const urgencyConfig = getUrgencyConfig(_t);
  const urgencyKeys = ['critical', 'high', 'medium', 'low'] as const;

  const customerTypes = ['all', 'public_hospital', 'chain_pharmacy', 'independent_pharmacy', 'primary_healthcare', 'clinic'];

  /* -------- data init -------- */
  useEffect(() => {
    if (!loaded) {
      dataEngine.init().then(() => setLoaded(true));
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setGenerating(true);
    const filter = customerTypeFilter === 'all' ? undefined : customerTypeFilter;
    const recs = await generateReplenishmentRecommendations(filter);
    setItems(recs);
    generatingRef.current = false;
    setGenerating(false);
    toast.success((_t['replenishment_toast_generated'] || 'Generated {count} suggestions').replace('{count}', String(recs.length)));
  }, [customerTypeFilter]);

  // Auto-generate on first load
  useEffect(() => {
    if (loaded && items.length === 0) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Auto-regenerate when customer type changes
  const isFirstTypeChange = useRef(true);
  useEffect(() => {
    if (isFirstTypeChange.current) {
      isFirstTypeChange.current = false;
      return;
    }
    if (loaded) handleGenerate();
  }, [customerTypeFilter, loaded, handleGenerate]);

  // Categories
  const availableCategories = useMemo(() => {
    if (!loaded) return [];
    return dataEngine.getCategories();
  }, [loaded]);

  useEffect(() => {
    if (availableCategories.length > 0 && categoryFilter.length === 0) {
      setCategoryFilter(availableCategories);
    }
  }, [availableCategories]);

  /* -------- filtering -------- */
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (!urgencyFilter.includes(item.urgency)) return false;
      if (!categoryFilter.includes(item.category)) return false;
      if (customerTypeFilter !== 'all' && item.customer_type !== customerTypeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.sku_id.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, urgencyFilter, categoryFilter, searchQuery, customerTypeFilter]);

  /* -------- stats -------- */
  const statsRaw = useMemo(() => ({
    total: filteredItems.length,
    critical: filteredItems.filter(i => i.urgency === 'critical').length,
    high: filteredItems.filter(i => i.urgency === 'high').length,
    totalQty: filteredItems.reduce((s, i) => s + i.suggested_qty, 0),
  }), [filteredItems]);

  const stats = {
    total: useCountUp(statsRaw.total),
    critical: useCountUp(statsRaw.critical),
    high: useCountUp(statsRaw.high),
    totalQty: useCountUp(statsRaw.totalQty),
  };

  /* -------- urgency distribution bar -------- */
  const urgencyDist = useMemo(() => {
    const total = items.length || 1;
    return urgencyKeys.map(key => {
      const count = items.filter(i => i.urgency === key).length;
      return { key, count, pct: (count / total) * 100, ...urgencyConfig[key] };
    }).filter(d => d.count > 0);
  }, [items]);

  /* -------- filter toggles -------- */
  const toggleUrgency = (urgency: string) => {
    setUrgencyFilter(prev =>
      prev.includes(urgency)
        ? prev.filter(u => u !== urgency)
        : [...prev, urgency]
    );
  };
  const toggleCategory = (cat: string) => {
    setCategoryFilter(prev =>
      prev.includes(cat)
        ? prev.filter(c => c !== cat)
        : [...prev, cat]
    );
  };

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-96 text-slate-400 gap-2">
        <Loader2 size={20} className="animate-spin" />
        {_t['replenishment_loading'] || '数据加载中...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AnimStyles />

      {/* ── Header ── */}
      <div>
        <h1 className="text-2xl font-bold">{_t['replenishment_title'] || '智能补货推荐'}</h1>
        <p className="text-sm opacity-70 mt-1">{_t['replenishment_subtitle'] || '为各类终端生成定制化补货清单，推荐订货数量与最佳补货时间'}</p>
      </div>

      {/* ── Stats cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: _t['replenishment_stat_total'] || '推荐补货项', value: stats.total, raw: statsRaw.total, color: '#38bdf8', icon: BarChart3 },
          { label: _t['replenishment_stat_critical'] || '紧急补货', value: stats.critical, raw: statsRaw.critical, color: '#f87171', icon: Zap },
          { label: _t['replenishment_stat_high'] || '高优先级', value: stats.high, raw: statsRaw.high, color: '#fbbf24', icon: TrendingUp },
          { label: _t['replenishment_stat_qty'] || '建议总数量', value: stats.totalQty, raw: statsRaw.totalQty, color: '#34d399', icon: ShieldCheck },
        ].map(s => (
          <Card
            key={s.label}
            className="border-gray-800/60 relative overflow-hidden group transition-all duration-200 hover:-translate-y-0.5"
            style={{ backgroundColor: '#111318' }}
          >
            <s.icon
              size={48}
              className="absolute -right-2 -top-2 opacity-[0.06] rotate-12 group-hover:opacity-[0.1] transition-opacity"
              style={{ color: s.color }}
            />
            <CardContent className="pt-6 relative z-10">
              <div className="text-xs text-slate-400">{s.label}</div>
              <div className="text-3xl font-bold mt-1" style={{ color: s.color }}>{s.value.toLocaleString()}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Urgency distribution bar ── */}
      {items.length > 0 && (
        <div className="rounded-xl border border-gray-800/60 p-4" style={{ backgroundColor: '#111318' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400">{_t['replenishment_urgency_dist'] || 'Urgency Distribution'}</span>
            <span className="text-[10px] text-slate-600">{(_t['replenishment_urgency_dist_total'] || '{count} items').replace('{count}', String(items.length))}</span>
          </div>
          <div className="flex h-3 rounded-full overflow-hidden">
            {urgencyDist.map(d => (
              <div
                key={d.key}
                className="h-full relative group/tooltip transition-all duration-300 hover:brightness-125"
                style={{ width: `${d.pct}%`, backgroundColor: d.bar }}
              >
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded bg-[#1f2937] border border-gray-700 text-[10px] text-slate-200 whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none z-20">
                  {(_t['replenishment_urgency_dist_tooltip'] || '{label} {count} ({pct}%)').replace('{label}', d.label).replace('{count}', String(d.count)).replace('{pct}', d.pct.toFixed(1))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 mt-2">
            {urgencyDist.map(d => (
              <div key={d.key} className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: d.bar }} />
                <span className="text-[10px] text-slate-500">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Filter toolbar ── */}
      <div className="rounded-xl border border-gray-800/60 p-4 space-y-4" style={{ backgroundColor: '#111318' }}>
        {/* Row 1: customer type + search + refresh */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <label className="text-[10px] text-slate-500 mb-1 block uppercase tracking-wider">{_t['replenishment_filter_customer_type'] || '客户类型'}</label>
            <Select value={customerTypeFilter} onValueChange={setCustomerTypeFilter}>
              <SelectTrigger className="bg-[#0A0C10] border-gray-700 text-slate-200 h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#1f2937] border-gray-700">
                {customerTypes.map(c => (
                  <SelectItem key={c} value={c} className="text-slate-200 text-xs">
                    {c === 'all' ? (_t['replenishment_all'] || '全部客户') : c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-56">
            <label className="text-[10px] text-slate-500 mb-1 block uppercase tracking-wider">{_t['replenishment_search_sku'] || '搜索 SKU'}</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={_t['replenishment_search_placeholder'] || '输入 SKU ID 搜索...'}
                className="pl-9 bg-[#0A0C10] border-gray-700 text-slate-200 placeholder:text-slate-600 h-9 text-xs"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <Button
            onClick={handleGenerate}
            disabled={generating}
            className="h-9 px-4 text-white text-xs"
            style={{ background: 'linear-gradient(135deg, #0055FF, #00D9C0)' }}
          >
            <RefreshCw size={14} className={`mr-1.5 ${generating ? 'animate-spin' : ''}`} />
            {generating ? (_t['common_generating'] || 'Generating...') : (_t['common_refresh'] || 'Refresh')}
          </Button>
        </div>

        {/* Row 2: urgency segmented control */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 mr-1">{_t['common_urgency'] || 'Urgency'}</span>
          <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden">
            {urgencyKeys.map(key => {
              const cfg = urgencyConfig[key];
              const selected = urgencyFilter.includes(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleUrgency(key)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                    selected
                      ? 'text-white'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                  style={selected ? { backgroundColor: `${cfg.color}18`, color: cfg.color } : {}}
                >
                  <cfg.icon size={12} />
                  {cfg.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: category pills */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 mr-1 shrink-0">{_t['common_category'] || 'Category'}</span>
          <div className="flex flex-wrap gap-1.5">
            {availableCategories.map(cat => {
              const selected = categoryFilter.includes(cat);
              return (
                <button
                  key={cat}
                  onClick={() => toggleCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] border transition-all duration-200 ${
                    selected
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                      : 'bg-transparent border-gray-700 text-slate-500 hover:border-gray-600 hover:text-slate-400'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── List ── */}
      <Card className="border-gray-800/60 relative overflow-hidden" style={{ backgroundColor: '#111318' }}>
        {/* subtle grid texture */}
        <div
          className="absolute inset-0 pointer-events-none opacity-50"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.03) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <CardHeader className="pb-3 relative z-10">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{_t['replenishment_list_title'] || '补货推荐清单'}</CardTitle>
            <span className="text-xs text-slate-500">
              {_t['common_showing']?.replace('{filtered}', String(filteredItems.length)).replace('{total}', String(items.length)) || `Showing ${filteredItems.length} / ${items.length}`}
            </span>
          </div>
        </CardHeader>
        <CardContent className="relative z-10">
          <div className="space-y-2 max-h-[700px] overflow-auto pr-2">
            {filteredItems.length === 0 ? (
              <div className="text-center py-14">
                <div className="truck-sway inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-500/10 mb-3">
                  <Truck size={28} className="text-slate-400" />
                </div>
                <p className="text-sm text-slate-300 font-medium">{_t['replenishment_empty_title'] || 'No matching suggestions'}</p>
                <p className="text-xs text-slate-600 mt-1">{_t['replenishment_empty_desc'] || 'Try adjusting filters or switching customer type'}</p>
              </div>
            ) : (
              filteredItems.slice(0, 100).map((item, idx) => {
                const cfg = urgencyConfig[item.urgency as keyof typeof urgencyConfig];
                const Icon = cfg.icon;
                return (
                  <div
                    key={idx}
                    className="rep-card group relative flex items-stretch rounded-xl border border-gray-800/50 hover:border-gray-700 transition-all duration-200 hover:-translate-y-0.5 overflow-hidden"
                    style={{
                      animationDelay: `${idx * 30}ms`,
                      backgroundColor: 'rgba(255,255,255,0.015)',
                    }}
                  >
                    {/* left urgency bar */}
                    <div
                      className="w-[3px] self-stretch shrink-0 transition-all duration-200 group-hover:brightness-125"
                      style={{ backgroundColor: cfg.bar }}
                    />

                    {/* icon column */}
                    <div className="py-3.5 pl-3 pr-2 shrink-0 flex items-start">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center"
                        style={{ backgroundColor: `${cfg.color}15` }}
                      >
                        <Icon size={16} style={{ color: cfg.color }} />
                      </div>
                    </div>

                    {/* main info */}
                    <div className="flex-1 min-w-0 py-3 pr-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-200">{item.sku_id}</span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                          style={{
                            backgroundColor: `${cfg.color}10`,
                            color: cfg.color,
                            borderColor: `${cfg.color}20`,
                          }}
                        >
                          {cfg.label}
                        </span>
                        <Badge variant="outline" className="text-[10px] h-5 border-gray-700 text-slate-500">
                          {item.category}
                        </Badge>
                      </div>

                      {/* compact info row */}
                      <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <MapPin size={10} />{item.customer_id}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock size={10} />{(_t['replenishment_days_supply_short'] || '{days} days').replace('{days}', String(item.days_of_supply.toFixed(1)))}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Package size={10} />{(_t['replenishment_stock_short'] || 'Stock {stock}').replace('{stock}', String(item.current_stock))}
                        </span>
                      </div>

                      {/* reason tooltip on hover */}
                      <div className="mt-1.5 relative inline-block">
                        <span className="text-[11px] text-slate-600 cursor-help border-b border-dashed border-slate-700 hover:text-slate-400 transition-colors">
                          {_t['common_view_reason'] || 'View reason'}
                        </span>
                        <div className="absolute left-0 bottom-full mb-1.5 px-2.5 py-1.5 rounded-lg bg-[#1a1f2e] border border-gray-700 text-[11px] text-slate-300 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 shadow-xl">
                          {item.reason}
                        </div>
                      </div>
                    </div>

                    {/* right column: qty + date */}
                    <div className="shrink-0 py-3 pr-4 flex flex-col items-end justify-center gap-1">
                      <div className="text-xl font-bold text-slate-100">{item.suggested_qty}{(_t['common_unit'] || '') && <span className="text-xs font-normal text-slate-500 ml-0.5">{_t['common_unit']}</span>}</div>
                      <div className="text-[10px] text-slate-500">{item.suggested_date}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
