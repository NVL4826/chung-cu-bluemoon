import api, { unwrap } from './api';
import type {
  ApartmentStatsCriterion,
  ApartmentStatsView,
  ResidentStatsCriterion,
  ResidentStatsScope,
  ResidentStatsView,
} from '../types/domain';

/**
 * Thống kê NV01 chỉ Ban quản trị (UC004 nhân khẩu theo đặc điểm, UC014 căn hộ theo đặc
 * điểm): thuần đọc tổng hợp tại thời điểm thống kê, không lưu báo cáo/kết xuất.
 */
export const nv01StatisticsService = {
  residents: (criterion: ResidentStatsCriterion, scope: ResidentStatsScope) =>
    unwrap<ResidentStatsView>(api.get('/statistics/residents', { params: { criterion, scope } })),
  apartments: (criterion: ApartmentStatsCriterion) =>
    unwrap<ApartmentStatsView>(api.get('/statistics/apartments', { params: { criterion } })),
};
