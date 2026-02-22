
export const requireRole = (...roles: string[]) => {
  return (req: any, res: any, next: any): void => {
    const auth = req.auth;
    if (!auth || !roles.includes(auth.role)) {
      res.status(403).json({ success: false, error: 'Forbidden', code: 'FORBIDDEN' });
      return;
    }
    next();
  };
};
