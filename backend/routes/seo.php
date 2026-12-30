<?php
declare(strict_types=1);

use Gimt\Admin\Seo\AuditController;
use Gimt\Admin\Seo\BacklinkController;
use Gimt\Admin\Seo\BingController;
use Gimt\Admin\Seo\FileController;
use Gimt\Admin\Seo\GoogleController;
use Gimt\Admin\Seo\HealthController;
use Gimt\Admin\Seo\IndexingController;
use Gimt\Admin\Seo\LinkController;
use Gimt\Admin\Seo\MissController;
use Gimt\Admin\Seo\OverrideController;
use Gimt\Admin\Seo\OverviewController;
use Gimt\Admin\Seo\RankingController;
use Gimt\Admin\Seo\RecordController;
use Gimt\Admin\Seo\RedirectController;
use Gimt\Admin\Seo\SearchController;
use Gimt\Admin\Seo\SpeedController;
use Gimt\Admin\Seo\SyncController;
use Gimt\Core\Router;
use Gimt\Seo\Tables;
use Gimt\Store\Seo\SeoController;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->get('/seo/sitemap', [SeoController::class, 'sitemap']);
    $r->get('/seo/redirect', [SeoController::class, 'redirect']);
    $r->get('/seo/meta', [SeoController::class, 'meta']);
    $r->get('/seo/structured', [SeoController::class, 'structured']);
    $r->get('/seo/robots', [SeoController::class, 'robots']);
    $r->get('/seo/llms', [SeoController::class, 'llms']);
    $r->post('/seo/misses', [SeoController::class, 'miss']);

    $r->group('/admin/seo', [Auth::requireAdmin('seo')], static function (Router $r): void {
        $r->get('/overview', [OverviewController::class, 'show']);
        $r->get('/health', [HealthController::class, 'show']);

        $r->get('/audits', [AuditController::class, 'index']);
        $r->post('/audits', [AuditController::class, 'store']);
        $r->put('/audits/settings', [AuditController::class, 'settings']);
        $r->get('/audits/{id:int}', [AuditController::class, 'show']);
        $r->post('/audits/{id:int}/work', [AuditController::class, 'work']);
        $r->post('/audits/{id:int}/stop', [AuditController::class, 'stop']);
        $r->get('/audits/{id:int}/pages', [AuditController::class, 'pages']);
        $r->get('/audits/{id:int}/pages/{page:int}', [AuditController::class, 'pageDetail']);
        $r->get('/audits/{id:int}/issues', [AuditController::class, 'issues']);

        $r->get('/records', [RecordController::class, 'index']);
        $r->put('/records', [RecordController::class, 'bulk']);
        $r->get('/record', [RecordController::class, 'show']);
        $r->put('/record', [RecordController::class, 'update']);
        $r->get('/patterns', [RecordController::class, 'patterns']);
        $r->put('/patterns', [RecordController::class, 'savePatterns']);
        $r->post('/patterns/preview', [RecordController::class, 'preview']);
        $r->get('/overrides', [OverrideController::class, 'index']);
        $r->post('/overrides', [OverrideController::class, 'store']);
        $r->put('/overrides/{id:int}', [OverrideController::class, 'update']);
        $r->delete('/overrides/{id:int}', [OverrideController::class, 'destroy']);

        $r->get('/redirects', [RedirectController::class, 'index']);
        $r->post('/redirects', [RedirectController::class, 'store']);
        $r->post('/redirects/import', [RedirectController::class, 'import']);
        $r->put('/redirects/{id:int}', [RedirectController::class, 'update']);
        $r->delete('/redirects/{id:int}', [RedirectController::class, 'destroy']);
        $r->get('/misses', [MissController::class, 'index']);
        $r->patch('/misses/{id:int}', [MissController::class, 'update']);
        $r->delete('/misses/{id:int}', [MissController::class, 'destroy']);

        $r->get('/structured', [FileController::class, 'structured']);
        $r->put('/structured', [FileController::class, 'saveStructured']);
        $r->post('/structured/preview', [FileController::class, 'previewStructured']);
        $r->get('/robots', [FileController::class, 'robots']);
        $r->put('/robots', [FileController::class, 'saveRobots']);
        $r->post('/robots/test', [FileController::class, 'testRobots']);
        $r->get('/llms', [FileController::class, 'llms']);
        $r->put('/llms', [FileController::class, 'saveLlms']);
        $r->get('/sitemap', [FileController::class, 'sitemap']);

        $r->get('/links', [LinkController::class, 'links']);
        $r->get('/images', [LinkController::class, 'images']);
        $r->put('/images', [LinkController::class, 'saveImages']);

        $r->get('/google', [GoogleController::class, 'show']);
        $r->put('/google', [GoogleController::class, 'update']);
        $r->delete('/google/{part}', [GoogleController::class, 'destroy']);
        $r->post('/google/check', [GoogleController::class, 'check']);
        $r->get('/search', [SearchController::class, 'show']);
        $r->get('/search/table', [SearchController::class, 'table']);
        $r->post('/search/inspect', [SearchController::class, 'inspect']);
        $r->get('/search/sitemaps', [SearchController::class, 'sitemaps']);
        $r->post('/search/sitemaps', [SearchController::class, 'submitSitemap']);

        $r->get('/speed', [SpeedController::class, 'show']);
        $r->post('/speed', [SpeedController::class, 'store']);
        $r->get('/speed/{id:int}', [SpeedController::class, 'find']);
        $r->post('/speed/{id:int}/run', [SpeedController::class, 'run']);

        $r->get('/indexnow', [HealthController::class, 'indexNowLog']);
        $r->post('/indexnow', [HealthController::class, 'indexNow']);

        $r->group('', [Tables::need(...)], static function (Router $r): void {
            $r->get('/rankings', [RankingController::class, 'index']);
            $r->post('/rankings', [RankingController::class, 'store']);
            $r->get('/rankings/overview', [RankingController::class, 'overview']);
            $r->get('/rankings/suggestions', [RankingController::class, 'suggestions']);
            $r->post('/rankings/bulk', [RankingController::class, 'bulk']);
            $r->get('/rankings/{id:int}', [RankingController::class, 'show']);
            $r->patch('/rankings/{id:int}', [RankingController::class, 'update']);
            $r->delete('/rankings/{id:int}', [RankingController::class, 'destroy']);

            $r->get('/indexing', [IndexingController::class, 'overview']);
            $r->put('/indexing/settings', [IndexingController::class, 'settings']);
            $r->get('/indexing/pages', [IndexingController::class, 'index']);
            $r->post('/indexing/pages/{id:int}/check', [IndexingController::class, 'check']);

            $r->get('/backlinks', [BacklinkController::class, 'index']);
            $r->post('/backlinks', [BacklinkController::class, 'store']);
            $r->get('/backlinks/overview', [BacklinkController::class, 'overview']);
            $r->post('/backlinks/import', [BacklinkController::class, 'import']);
            $r->post('/backlinks/bulk', [BacklinkController::class, 'bulk']);
            $r->post('/backlinks/{id:int}/check', [BacklinkController::class, 'check']);
            $r->delete('/backlinks/{id:int}', [BacklinkController::class, 'destroy']);
            $r->get('/bing', [BingController::class, 'show']);
            $r->put('/bing', [BingController::class, 'update']);
            $r->delete('/bing', [BingController::class, 'destroy']);
            $r->post('/bing/check', [BingController::class, 'check']);

            $r->get('/vitals', [SpeedController::class, 'vitals']);
            $r->post('/sync/{part}', [SyncController::class, 'store']);
        });
    });
};
