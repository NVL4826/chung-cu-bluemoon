import { useEffect, useState } from 'react';
import { householdService } from '../services/household.service';
import { residentService } from '../services/household.service';
import { donationCampaignService } from '../services/donation.service';
import { populationChangeService } from '../services/populationChange.service';
import { feeCollectionService } from '../services/fee.service';
import { fetchAllPages } from '../services/api';
import { Alert, Card, Col, Row, Statistic, Typography } from 'antd';

interface Stat {
  label: string;
  value: string;
}

export default function DashboardPage() {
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
          { label: 'Households', value: String(households.totalElements) },
          { label: 'Residents', value: String(residents.totalElements) },
          { label: 'Active donation campaigns', value: String(active.length) },
          { label: 'Pending population changes', value: String(pending.length) },
          { label: `Fees expected (${month})`, value: String(feeStats.expectedAmount ?? 0) },
          { label: `Fees collected (${month})`, value: String(feeStats.collectedAmount ?? 0) },
          { label: `Collection rate (${month})`, value: `${feeStats.collectionRate ?? 0}%` },
        ]);
      } catch {
        setError('Could not load dashboard data. Is the backend running and are you signed in?');
      }
    }
    void load();
  }, []);

  return (
    <div>
      <Typography.Title
        level={1}
        style={{
          marginTop: 0,
          marginBottom: 16
        }}>Dashboard</Typography.Title>
      {error && <Alert
        type='error'
        showIcon
        style={{
          marginBottom: 14
        }}
        message={error}></Alert>}
      <Row gutter={[16, 16]}>
        {stats.map((stat) => (
          <Col key={stat.label} xs={24} sm={12} lg={8} xl={6}>
            <Card>
              <Statistic title={stat.label} value={stat.value} />
            </Card>
          </Col>
        ))}
      </Row>
    </div>
  );
}
