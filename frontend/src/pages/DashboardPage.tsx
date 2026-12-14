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
import { Alert, Button, Card, Col, Row, Statistic } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';

interface Stat {
  label: string;
  value: string;
  // UX-5 (Mẫu D): lối tắt sang trang xử lý, suy từ chính số liệu đã tải — không thêm API.
  shortcutLabel?: string;
  shortcutPath?: string;
}

export default function DashboardPage() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stat[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const now = new Date();
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const [households, residents, active, pending, feeStats] = await Promise.all([
          householdService.list(0, 5),
          residentService.list(0, 5),
          donationCampaignService.listActive(),
          fetchAllPages((page, size) => populationChangeService.list(page, size))
            .then((changes) => changes.filter((c) => !c.isApproved)),
          feeCollectionService.statistics(month),
        ]);
        setStats([
          { label: t.menu.households, value: String(households.totalElements), shortcutLabel: t.pages.dashboard.manageHouseholds, shortcutPath: '/households' },
          { label: t.menu.residents, value: String(residents.totalElements), shortcutLabel: t.pages.dashboard.manageResidents, shortcutPath: '/residents' },
          {
            label: t.pages.dashboard.activeDonationCampaigns, value: String(active.length),
            ...(active.length > 0 ? { shortcutLabel: t.pages.dashboard.viewCampaigns, shortcutPath: '/donation-campaigns' } : {}),
          },
          {
            label: t.pages.dashboard.pendingPopulationChanges, value: String(pending.length),
            ...(pending.length > 0 ? { shortcutLabel: t.pages.dashboard.reviewChanges, shortcutPath: '/population-changes' } : {}),
          },
          { label: t.pages.dashboard.feesExpected.replace('{month}', month), value: `${Number(feeStats.expectedAmount ?? 0).toLocaleString('vi-VN')} ₫` },
          { label: t.pages.dashboard.feesCollected.replace('{month}', month), value: `${Number(feeStats.collectedAmount ?? 0).toLocaleString('vi-VN')} ₫` },
          {
            label: t.pages.dashboard.collectionRate.replace('{month}', month), value: `${Number((feeStats.collectionRate ?? 0).toFixed(1))}%`,
            ...((feeStats.collectionRate ?? 0) < 100
              ? { shortcutLabel: t.pages.dashboard.viewPaymentStatus, shortcutPath: '/fee-batch-payment-status' }
              : {}),
          },
        ]);
      } catch {
        setError(t.pages.dashboard.loadError);
      }
    }
    void load();
    // Nhãn thẻ số theo locale hiện tại — đổi ngôn ngữ thì tải lại để nhãn đổi theo.
  }, [t]);

  return (
    <div>
      <PageHeader title={t.menu.dashboard} />
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        title={error}></Alert>}
      <Row gutter={[16, 16]}>
        {stats.map((stat) => (
          <Col key={stat.label} xs={24} sm={12} lg={8} xl={6}>
            <Card>
              <Statistic title={stat.label} value={stat.value} />
              {stat.shortcutLabel && stat.shortcutPath && (
                <Button
                  type="link"
                  size="small"
                  icon={<ArrowRightOutlined />}
                  style={{ paddingInline: 0, marginTop: 8 }}
                  onClick={() => void navigate(stat.shortcutPath!)}
                >
                  {stat.shortcutLabel}
                </Button>
              )}
            </Card>
          </Col>
        ))}
      </Row>
    </div>
  );
}
