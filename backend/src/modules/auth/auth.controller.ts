import type { Request, Response } from 'express';
import { ApiError, ApiResponse } from '@shared/responses';
import { AuthService } from './auth.service';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  LogoutInput,
  RefreshInput,
  ResetPasswordInput,
} from './auth.validation';
import type { RequestMeta } from './auth.types';

function requestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

/**
 * Auth module — HTTP controllers.
 *
 * Translates requests into `AuthService` calls and responds via
 * `shared/responses`. No business logic lives here — see
 * `auth.service.ts` for that.
 */
export class AuthController {
  private readonly authService = new AuthService();

  login = async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body as LoginInput;
    const { user, tokens } = await this.authService.login(email, password, requestMeta(req));
    res.status(200).json(new ApiResponse(200, { user, ...tokens }, 'Login successful'));
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = req.body as RefreshInput;
    const tokens = await this.authService.refresh(refreshToken, requestMeta(req));
    res.status(200).json(new ApiResponse(200, tokens, 'Token refreshed'));
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { refreshToken } = req.body as LogoutInput;
    await this.authService.logout(req.user.id, refreshToken, requestMeta(req));
    res.status(200).json(new ApiResponse(200, null, 'Logged out successfully'));
  };

  changePassword = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const { currentPassword, newPassword } = req.body as ChangePasswordInput;
    const { user, tokens } = await this.authService.changePassword(
      req.user.id,
      currentPassword,
      newPassword,
      requestMeta(req),
    );
    res.status(200).json(new ApiResponse(200, { user, ...tokens }, 'Password changed successfully'));
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body as ForgotPasswordInput;
    await this.authService.forgotPassword(email);
    res
      .status(200)
      .json(
        new ApiResponse(200, null, 'If an account exists for that email, a reset link has been sent'),
      );
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    const { token, newPassword } = req.body as ResetPasswordInput;
    await this.authService.resetPassword(token, newPassword, requestMeta(req));
    res.status(200).json(new ApiResponse(200, null, 'Password reset successfully'));
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }
    const user = await this.authService.me(req.user.id);
    res.status(200).json(new ApiResponse(200, user));
  };
}
