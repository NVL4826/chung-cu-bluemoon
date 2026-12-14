import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { householdService } from '../services/household.service';
import { residentService } from '../services/household.service';
import { donationCampaignService } from '../services/donation.service';
import { populationChangeService } from '../services/populationChange.service';
import { feeCollectionService } from '../services/fee.service';
import { fetchAllPages } from '../services/api';
import PageHeader from '../components/PageHeader';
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
          { label: 'Households', value: String(households.totalElements), shortcutLabel: 'Manage households', shortcutPath: '/households' },
          { label: 'Residents', value: String(residents.totalElements), shortcutLabel: 'Manage residents', shortcutPath: '/residents' },
          {
            label: 'Active donation campaigns', value: String(active.length),
            ...(active.length > 0 ? { shortcutLabel: 'View campaigns', shortcutPath: '/donation-campaigns' } : {}),
          },
          {
            label: 'Pending population changes', value: String(pending.length),
            ...(pending.length > 0 ? { shortcutLabel: 'Review changes', shortcutPath: '/population-changes' } : {}),
          },
          { label: `Fees expected (${month})`, value: String(feeStats.expectedAmount ?? 0) },
          { label: `Fees collected (${month})`, value: String(feeStats.collectedAmount ?? 0) },
          {
            label: `Collection rate (${month})`, value: `${feeStats.collectionRate ?? 0}%`,
            ...((feeStats.collectionRate ?? 0) < 100
              ? { shortcutLabel: 'View payment status', shortcutPath: '/fee-batch-payment-status' }
              : {}),
          },
        ]);
      } catch {
        setError('Could not load dashboard data. Is the backend running and are you signed in?');
      }
    }
    void load();
  }, []);

  return (
    <div>
      <PageHeader title="Dashboard" />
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
