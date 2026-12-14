import { describe, expect, it } from 'vitest';
import { authService } from '../services/auth.service';
import { userService } from '../services/user.service';
import { complaintService } from '../services/complaint.service';
import { notificationService } from '../services/notification.service';
import { nv07StatisticsService } from '../services/nv07Statistics.service';

describe('FE-5 services', () => {
  it('auth service exposes own profile update and password change (UC022/023)', () => {
    for (const method of ['updateProfile', 'changePassword']) {
      expect(typeof (authService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('user service exposes resident-account lifecycle (UC018-020/024)', () => {
    for (const method of ['getByUsername', 'residentAccountPreview', 'createResidentAccount', 'activate', 'reject', 'lock', 'unlock', 'cancel']) {
      expect(typeof (userService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('complaint service exposes resident submit/list and admin receive/process (UC054-056)', () => {
    for (const method of ['submit', 'listMine', 'getMine', 'listForAdmin', 'getForAdmin', 'receive', 'process']) {
      expect(typeof (complaintService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('notification service exposes send/preview-list/retract and resident inbox (UC051-053)', () => {
    for (const method of ['send', 'listForAdmin', 'getForAdmin', 'retract', 'listMine', 'getMine']) {
      expect(typeof (notificationService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });

  it('nv07 statistics service exposes UC057-062 queries', () => {
    for (const method of ['householdQuery', 'typeSummary', 'householdCounts', 'donationCampaignOptions', 'donationStats', 'parkingStats', 'parkingHouseholds', 'overdueHouseholds']) {
      expect(typeof (nv07StatisticsService as unknown as Record<string, unknown>)[method]).toBe('function');
    }
  });
});
