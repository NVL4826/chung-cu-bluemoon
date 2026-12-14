import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { householdService } from '../services/household.service';
import { residentService } from '../services/household.service';
import { donationCampaignService } from '../services/donation.service';
import { populationChangeService } from '../services/populationChange.service';
import { feeCollectionService } from '../services/fee.service';
import { fetchAllPages } from '../services/api';
import PageHeader from '../components/PageHeader';
import { useLocale } from '../i18n/LocaleContext';
import { formatMoneyVnd, formatMonthLabel, formatPercent } from '../i18n/labels';
import { Alert, Button, Card, Col, Row, Skeleton, Statistic, Typography } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';

interface Stat {
  key: string;
  label: string;
  value: string;
  shortcutLabel: string;
  shortcutPath: string;
  error?: boolean;
}

// Mẫu D (trang tổng quan/lối tắt): mọi thẻ luôn có lối tắt tới trang xử lý liên quan,
// kể cả khi giá trị bằng 0 (DASH-01). Tải từng nguồn độc lập (DASH-04): một nguồn
// lỗi chỉ làm thẻ đó báo lỗi, các thẻ còn lại vẫn hiện số.
export default function DashboardPage() {
  const { t, locale } = useLocale();
  const D = t.pages.dashboard;
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [loadedAt, setLoadedAt] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
      const monthLabel = formatMonthLabel(month);
      const results = await Promise.allSettled([
        householdService.list(0, 5),
        residentService.list(0, 5),
        donationCampaignService.listActive(),
        fetchAllPages((page, size) => populationChangeService.list(page, size))
          .then((changes) => changes.filter((c) => !c.isApproved)),
        feeCollectionService.statistics(month),
      ]);
      if (cancelled) return;
      const [hh, rs, act, pend, fees] = results;
      const err = (r: PromiseSettledResult<unknown>) => r.status === 'rejected';
      const feeStats = fees.status === 'fulfilled' ? fees.value : null;
      const rateValue = feeStats && Number(feeStats.expectedAmount ?? 0) > 0
        ? formatPercent(Number(feeStats.collectionRate ?? 0), locale)
        : D.noData;
      setStats([
        {
          key: 'households', label: t.menu.households,
          value: hh.status === 'fulfilled' ? String(hh.value.totalElements) : D.noData,
          shortcutLabel: D.manageHouseholds, shortcutPath: '/households', error: err(hh),
        },
        {
          key: 'residents', label: t.menu.residents,
          value: rs.status === 'fulfilled' ? String(rs.value.totalElements) : D.noData,
          shortcutLabel: D.manageResidents, shortcutPath: '/residents', error: err(rs),
        },
        {
          key: 'campaigns', label: D.activeDonationCampaigns,
          value: act.status === 'fulfilled' ? String(act.value.length) : D.noData,
          shortcutLabel: D.viewCampaigns, shortcutPath: '/donation-campaigns', error: err(act),
        },
        {
          key: 'changes', label: D.pendingPopulationChanges,
          value: pend.status === 'fulfilled' ? String(pend.value.length) : D.noData,
          shortcutLabel: D.reviewChanges, shortcutPath: '/population-changes', error: err(pend),
        },
        {
          key: 'expected', label: D.feesExpected.replace('{month}', monthLabel),
          value: feeStats ? formatMoneyVnd(Number(feeStats.expectedAmount ?? 0), locale) : D.noData,
          shortcutLabel: D.viewFees, shortcutPath: '/fees', error: err(fees),
        },
        {
          key: 'collected', label: D.feesCollected.replace('{month}', monthLabel),
          value: feeStats ? formatMoneyVnd(Number(feeStats.collectedAmount ?? 0), locale) : D.noData,
          shortcutLabel: D.viewFees, shortcutPath: '/fees', error: err(fees),
        },
        {
          key: 'rate', label: D.collectionRate.replace('{month}', monthLabel),
          value: fees.status === 'fulfilled' ? rateValue : D.noData,
          shortcutLabel: D.viewPaymentStatus, shortcutPath: '/fee-batch-payment-status', error: err(fees),
        },
        {
          key: 'statistics', label: D.statisticsCard,
          value: D.noData,
          shortcutLabel: D.viewStatistics, shortcutPath: '/fee-parking-statistics',
        },
      ]);
      setLoadedAt(`${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`);
    }
    void load();
    return () => { cancelled = true; };
    // Nhãn thẻ số theo locale hiện tại — đổi ngôn ngữ thì tải lại để nhãn đổi theo.
  }, [t, locale, D]);

  return (
    <div>
      <PageHeader title={t.menu.dashboard} />
      {stats !== null && loadedAt && (
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          {D.dataAsAt.replace('{when}', loadedAt)}
        </Typography.Text>
      )}
      <Row gutter={[16, 16]}>
        {(stats ?? Array.from({ length: 8 }, () => null)).map((stat, index) => (
          <Col key={stat?.key ?? index} xs={24} sm={12} lg={8} xl={6}>
            <Card style={{ height: '100%' }}>
              {stat === null ? (
                <Skeleton active paragraph={{ rows: 1 }} />
              ) : (
                <>
                  <Statistic title={stat.label} value={stat.value} />
                  {stat.error && (
                    <Alert type="warning" showIcon style={{ marginTop: 8 }} title={D.cardError} />
                  )}
                  <div style={{ minHeight: 28, marginTop: 8 }}>
                    <Button
                      type="link"
                      size="small"
                      icon={<ArrowRightOutlined />}
                      style={{ paddingInline: 0 }}
                      onClick={() => void navigate(stat.shortcutPath)}
                    >
                      {stat.shortcutLabel}
                    </Button>
                  </div>
                </>
              )}
            </Card>
          </Col>
        ))}
      </Row>
    </div>
  );
}
