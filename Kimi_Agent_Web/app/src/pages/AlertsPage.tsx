import { useMemo, useState } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { useOutletContext } from 'react-router';
import { getAlertsByType, type AlertItem, type AlertSeverity, type AlertType } from '../lib/alertEngine';
import {
  Card, CardHeader, CardTitle, CardContent,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  Bell, AlertTriangle, AlertCircle, Info, CheckCircle,
  PackageSearch, TrendingUp, Clock, Thermometer, MapPin,
  Box, Activity,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Type config                                                       */
/* ------------------------------------------------------------------ */
function getTypeConfig(t: Record<string, string>): Record<AlertType, { icon: any; label: string; color: string; bg: string }> {
  return {
    stockout: { icon: PackageSearch, label: t['alert_type_stockout'] || '缺货预警', color: '#f87171', bg: 'bg-red-500/15' },
    overstock: { icon: TrendingUp, label: t['alert_type_overstock'] || '积压告警', color: '#38bdf8', bg: 'bg-sky-500/15' },
    near_expiry: { icon: Clock, label: t['alert_type_near_expiry'] || '临期预警', color: '#fbbf24', bg: 'bg-amber-500/15' },
    slow_mover: { icon: Thermometer, label: t['alert_type_slow_mover'] || '滞销提醒', color: '#94a3b8', bg: 'bg-slate-500/15' },
    promotion_opportunity: { icon: Bell, label: t['promotion_opportunity'] || '促销机会', color: '#34d399', bg: 'bg-emerald-500/15' },
  };
}

function getSeverityConfig(t: Record<string, string>): Record<AlertSeverity, { icon: any; label: string; color: string; border: string; bar: string }> {
  return {
    critical: { icon: AlertTriangle, label: t['alert_severity_critical'] || 'Critical', color: '#f87171', border: 'border-red-500/30', bar: '#f87171' },
    warning:  { icon: AlertCircle,  label: t['alert_severity_warning'] || 'Warning', color: '#fbbf24', border: 'border-amber-500/30', bar: '#fbbf24' },
    info:     { icon: Info,         label: t['alert_severity_info'] || 'Info', color: '#38bdf8', border: 'border-sky-500/30',   bar: '#38bdf8' },
  };
}

/* ------------------------------------------------------------------ */
/*  Inline keyframes (injected once)                                  */
/* ------------------------------------------------------------------ */
const SlideInStyles = () => (
  <style>{`
    @keyframes slideInUp {
      from { opacity: 0; transform: translateY(12px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes breathe {
      0%, 100% { transform: scale(1); }
      50%      { transform: scale(1.1); }
    }
    @keyframes badgePop {
      0%   { transform: scale(1); }
      50%  { transform: scale(1.25); }
      100% { transform: scale(1); }
    }
    .alert-card {
      animation: slideInUp 0.3s ease-out both;
    }
    .breathe-icon {
      animation: breathe 3s ease-in-out infinite;
    }
    .badge-pop {
      animation: badgePop 0.3s ease-out;
    }
  `}</style>
);

/* ------------------------------------------------------------------ */
/*  Main component                                                    */
/* ------------------------------------------------------------------ */
export default function AlertsPage() {
  const { t } = useTranslation();
  const { alerts, setAlerts } = useOutletContext<{ alerts: AlertItem[]; setAlerts: React.Dispatch<React.SetStateAction<AlertItem[]>> }>();
  const [activeTab, setActiveTab] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<AlertSeverity | 'all'>('all');

  const _t = t as Record<string, string>;
  const typeConfig = getTypeConfig(_t);
  const severityConfig = getSeverityConfig(_t);

  const byType = useMemo(() => getAlertsByType(alerts), [alerts]);

  const unreadCount = alerts.filter(a => !a.read).length;

  /* severity counts */
  const severityCounts = useMemo(() => ({
    critical: alerts.filter(a => a.severity === 'critical').length,
    warning:  alerts.filter(a => a.severity === 'warning').length,
    info:     alerts.filter(a => a.severity === 'info').length,
  }), [alerts]);

  /* filtered alerts (type + severity intersection) */
  const filtered = useMemo(() => {
    const base = activeTab === 'all' ? alerts : byType[activeTab as AlertType] || [];
    if (severityFilter === 'all') return base;
    return base.filter(a => a.severity === severityFilter);
  }, [alerts, activeTab, severityFilter, byType]);

  /* actions */
  const markAllRead = () => {
    setAlerts(prev => prev.map(a => ({ ...a, read: true })));
    toast.success(_t['alerts_toast_all_read'] || 'Marked all as read');
  };

  const markOneRead = (id: string) => {
    setAlerts(prev =>
      prev.map(a => (a.id === id ? { ...a, read: true } : a))
    );
  };

  /* filter pills data */
  const typePills = [
    { key: 'all' as const,               label: _t['alerts_all']      || '全部', count: alerts.length },
    { key: 'stockout' as AlertType,      label: _t['alerts_stockout'] || '缺货', count: byType.stockout.length },
    { key: 'overstock' as AlertType,     label: _t['alerts_overstock']|| '积压', count: byType.overstock.length },
    { key: 'near_expiry' as AlertType,   label: _t['alerts_expiry']   || '临期', count: byType.near_expiry.length },
    { key: 'slow_mover' as AlertType,    label: _t['alerts_slow']     || '滞销', count: byType.slow_mover.length },
  ].filter(p => p.key === 'all' || p.count > 0);

  return (
    <div className="space-y-6">
      <SlideInStyles />

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{_t['alerts_title'] || '智能预警推送'}</h1>
          {unreadCount > 0 && (
            <span className="badge-pop inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-red-500/15 text-red-400 border border-red-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
              {unreadCount} {_t['alerts_unread'] || 'unread'}
            </span>
          )}
          {unreadCount === 0 && alerts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
              <CheckCircle size={12} />
              {_t['alerts_all_processed'] || 'All processed'}
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <Button
            onClick={markAllRead}
            className="h-9 text-white"
            style={{ background: 'linear-gradient(135deg, #0055FF, #00D9C0)' }}
          >
            <CheckCircle size={14} className="mr-1.5" />
            {_t['alerts_mark_all'] || '全部标为已读'}
          </Button>
        )}
      </div>

      {/* ── Severity filter ── */}
      <div className="flex items-center gap-2">
        {([
          { key: 'all' as const, label: _t['alerts_severity_all'] || 'All Severities', color: '#94a3b8' },
          { key: 'critical' as AlertSeverity, label: `${severityConfig.critical.label} (${severityCounts.critical})`, color: '#f87171' },
          { key: 'warning' as AlertSeverity,  label: `${severityConfig.warning.label} (${severityCounts.warning})`,  color: '#fbbf24' },
          { key: 'info' as AlertSeverity,     label: `${severityConfig.info.label} (${severityCounts.info})`,     color: '#38bdf8' },
        ]).map(s => (
          <button
            key={s.key}
            onClick={() => setSeverityFilter(s.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-200 ${
              severityFilter === s.key
                ? 'text-white border-transparent'
                : 'text-slate-400 border-gray-700 hover:border-gray-600 hover:text-slate-300'
            }`}
            style={severityFilter === s.key ? { backgroundColor: `${s.color}25`, borderColor: `${s.color}40`, color: s.color } : {}}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* ── Type filter pills ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {typePills.map(item => {
          const isActive = activeTab === item.key;
          const cfg = item.key === 'all' ? null : typeConfig[item.key];
          const Icon = cfg?.icon ?? Bell;
          return (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key)}
              className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all duration-200 ${
                isActive
                  ? 'shadow-[0_0_12px_rgba(0,217,192,0.12)]'
                  : 'hover:bg-white/[0.03]'
              }`}
              style={{
                backgroundColor: isActive ? 'rgba(0,217,192,0.08)' : '#111318',
                borderColor: isActive ? 'rgba(0,217,192,0.35)' : 'rgba(255,255,255,0.06)',
              }}
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: cfg ? `${cfg.color}18` : '#1f2937' }}
              >
                <Icon size={16} style={{ color: cfg?.color ?? '#94a3b8' }} />
              </div>
              <div>
                <div className="text-[10px] text-slate-500">{item.label}</div>
                <div className="text-xl font-bold" style={{ color: cfg?.color ?? '#e2e8f0' }}>{item.count}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Alert List ── */}
      <Card className="border-gray-800/60" style={{ backgroundColor: '#111318' }}>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Bell size={16} className="text-yellow-400" />
            {_t['alerts_list'] || '预警列表'}
            <span className="text-xs text-slate-500 font-normal ml-1">
              {_t['common_showing']?.replace('{filtered}', String(filtered.length)).replace('{total}', String(alerts.length)) || `${filtered.length} / ${alerts.length}`}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-[700px] overflow-auto pr-2">
            {filtered.map((alert, idx) => {
              const typeCfg = typeConfig[alert.type];
              const sevCfg = severityConfig[alert.severity];
              const TypeIcon = typeCfg.icon;
              const SevIcon = sevCfg.icon;
              const isUnread = !alert.read;

              return (
                <div
                  key={alert.id}
                  className={`alert-card group relative flex items-start gap-0 rounded-xl border overflow-hidden transition-all duration-300 cursor-pointer ${
                    isUnread
                      ? `${sevCfg.border} bg-white/[0.02]`
                      : 'border-gray-800/40 opacity-55 hover:opacity-75'
                  }`}
                  style={{ animationDelay: `${idx * 40}ms` }}
                  onClick={() => isUnread && markOneRead(alert.id)}
                >
                  {/* Left severity bar */}
                  <div
                    className="w-[3px] self-stretch shrink-0 transition-colors duration-300"
                    style={{ backgroundColor: isUnread ? sevCfg.bar : '#374151' }}
                  />

                  {/* Icon column */}
                  <div className="py-3.5 pl-3 pr-2 shrink-0">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center"
                      style={{ backgroundColor: `${typeCfg.color}15` }}
                    >
                      <TypeIcon size={16} style={{ color: typeCfg.color }} />
                    </div>
                  </div>

                  {/* Main content */}
                  <div className="flex-1 min-w-0 py-3 pr-3">
                    {/* Title row */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-semibold ${isUnread ? 'text-slate-100' : 'text-slate-500'}`}>
                        {alert.title}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium"
                        style={{
                          backgroundColor: `${sevCfg.color}15`,
                          color: sevCfg.color,
                          border: `1px solid ${sevCfg.color}25`,
                        }}
                      >
                        <SevIcon size={10} />
                        {sevCfg.label}
                      </span>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]" />
                      )}
                    </div>

                    {/* Compact info row */}
                    <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin size={10} />{alert.customer_id}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Box size={10} />{alert.sku_id}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Activity size={10} />
                        {alert.metric_value}{alert.metric_unit}
                      </span>
                      <span className="text-[11px] text-slate-600">{alert.timestamp}</span>
                    </div>

                    {/* Suggested action */}
                    {alert.suggested_action && (
                      <div className="mt-2 inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/15">
                        {_t['alerts_action'] || 'Action'}: {alert.suggested_action}
                      </div>
                    )}
                  </div>

                  {/* Hover overlay hint for unread */}
                  {isUnread && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <span className="text-[10px] text-slate-500 bg-black/40 px-2 py-1 rounded">
                        {_t['alerts_click_to_read'] || 'Click to mark read'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div className="text-center py-14">
                <div className="breathe-icon inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-500/10 mb-3">
                  <CheckCircle size={28} className="text-emerald-400" />
                </div>
                <p className="text-sm text-slate-300 font-medium">
                  {alerts.length === 0 ? (_t['alerts_empty'] || 'No alerts') : (_t['alerts_empty_all_done'] || 'All alerts processed')}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  {alerts.length === 0 ? (_t['alerts_empty_no_data_desc'] || 'No inventory anomalies detected') : (_t['alerts_empty_done_desc'] || 'Keep up the good inventory management')}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
