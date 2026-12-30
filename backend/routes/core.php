<?php
declare(strict_types=1);

use Gimt\Api\AuthController;
use Gimt\Api\SiteController;
use Gimt\Core\Router;
use Gimt\Support\Auth;
use Gimt\Support\Features;

return static function (Router $r): void {
    $r->get('/health', [SiteController::class, 'health']);
    $r->get('/site', [SiteController::class, 'site']);
    $r->get('/categories', [SiteController::class, 'categories']);
    $r->get('/categories/{slug}', [SiteController::class, 'category']);

    $r->get('/auth/me', [AuthController::class, 'me']);
    $r->post('/auth/register', [AuthController::class, 'register'], [Features::need('registration')]);
    $r->post('/auth/login', [AuthController::class, 'login'], [Features::need('sign_in', 'Signing in is closed for the moment. Please try again later.')]);
    $r->post('/auth/logout', [AuthController::class, 'logout']);
    $r->post('/auth/forgot-password', [AuthController::class, 'forgotPassword']);
    $r->post('/auth/reset-password', [AuthController::class, 'resetPassword']);
    $r->post('/auth/verify-email', [AuthController::class, 'verifyEmail']);

    $r->group('', [Auth::requireUser()], static function (Router $r): void {
        $r->post('/auth/resend-verification', [AuthController::class, 'resendVerification']);
        $r->patch('/account', [AuthController::class, 'updateProfile']);
        $r->post('/account/password', [AuthController::class, 'changePassword']);
    });
};
