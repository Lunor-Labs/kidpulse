import { NextFunction, Request, Response } from 'express';
import { AdminDashboardService } from '../services/AdminDashboardService';

export class AdminDashboardController {
  constructor(private dashboardService = new AdminDashboardService()) {}

  overview = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.dashboardService.overview();
      res.json({ data });
    } catch (error) {
      next(error);
    }
  };
}
