<?php
declare(strict_types=1);

use Gimt\Admin\Auth\SessionController;
use Gimt\Admin\Security\AddressController;
use Gimt\Admin\Security\EmergencyController;
use Gimt\Admin\Security\PeopleController;
use Gimt\Admin\Security\PolicyController;
use Gimt\Admin\Security\ProfileController;
use Gimt\Core\Router;
use Gimt\Security\Security;
use Gimt\Support\Auth;

/** Signing in to the panel and what protects it. The first step, POST /admin/login, is in admin-catalog.php. */
return static function (Router $r): void {
    $need = Security::need(...);

    $r->group('/admin/login', [$need], static function (Router $r): void {
        $r->get('/options', [SessionController::class, 'options']);
        $r->post('/otp', [SessionController::class, 'otp']);
        $r->post('/code', [SessionController::class, 'code']);
        $r->post('/email-code', [SessionController::class, 'mailCode']);
    });
    // For everybody in the panel, about themself.
    $r->group('/admin', [Auth::requireAdmin(), $need], static function (Router $r): void {
        $r->post('/session/keep', [SessionController::class, 'keep']);
        $r->get('/profile', [ProfileController::class, 'show']);
        $r->patch('/profile', [ProfileController::class, 'update']);
        $r->post('/profile/avatar', [ProfileController::class, 'avatar']);
        $r->delete('/profile/avatar', [ProfileController::class, 'removeAvatar']);
        $r->post('/profile/two-factor/start', [ProfileController::class, 'startTwoFactor']);
        $r->post('/profile/two-factor/confirm', [ProfileController::class, 'confirmTwoFactor']);
        $r->post('/profile/two-factor/recovery-codes', [ProfileController::class, 'recoveryCodes']);
        $r->post('/profile/two-factor/off', [ProfileController::class, 'twoFactorOff']);
        $r->delete('/profile/sessions', [ProfileController::class, 'endOtherSessions']);
        $r->delete('/profile/sessions/{id:int}', [ProfileController::class, 'endSession']);
        $r->delete('/profile/trusted-devices/{id:int}', [ProfileController::class, 'forgetDevice']);
        $r->get('/profile/activity', [ProfileController::class, 'activity']);
    });
    $r->group('/admin/security', [Auth::requireAdmin('staff'), $need], static function (Router $r): void {
        $r->get('/policy', [PolicyController::class, 'show']);
        $r->put('/policy', [PolicyController::class, 'update']);
        $r->get('/users', [PeopleController::class, 'index']);
        $r->delete('/locks/{id:int}', [PeopleController::class, 'unlock']);
        $r->post('/users/{id:int}/reset-two-factor', [PeopleController::class, 'resetTwoFactor']);
        $r->post('/users/{id:int}/require-password', [PeopleController::class, 'requirePassword']);
        $r->post('/users/{id:int}/sign-out', [PeopleController::class, 'signOut']);
        $r->get('/history', [PeopleController::class, 'history']);
        $r->get('/sessions', [PeopleController::class, 'sessions']);
        $r->delete('/sessions/{id:int}', [PeopleController::class, 'endSession']);
        $r->get('/addresses', [AddressController::class, 'index']);
        $r->post('/addresses', [AddressController::class, 'store']);
        $r->put('/addresses/allow-only', [AddressController::class, 'allowOnly']);
        $r->delete('/addresses/{id:int}', [AddressController::class, 'destroy']);
        $r->get('/emergency', [EmergencyController::class, 'show']);
        $r->post('/emergency/lockdown', [EmergencyController::class, 'lockdown']);
        $r->post('/emergency/sign-out', [EmergencyController::class, 'signOut']);
    });
};
