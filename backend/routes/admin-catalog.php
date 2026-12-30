<?php
declare(strict_types=1);

use Gimt\Admin\Auth\SessionController;
use Gimt\Admin\Catalog\AuthorController;
use Gimt\Admin\Catalog\BrandController;
use Gimt\Admin\Catalog\CategoryController;
use Gimt\Admin\Catalog\CollectionController;
use Gimt\Admin\Catalog\EbookController;
use Gimt\Admin\Catalog\IsbnController;
use Gimt\Admin\Catalog\OptionsController;
use Gimt\Admin\Catalog\ProductController;
use Gimt\Admin\Catalog\TermController;
use Gimt\Admin\Dashboard\DashboardController;
use Gimt\Admin\Inventory\InventoryController;
use Gimt\Admin\Media\MediaController;
use Gimt\Admin\Vendors\PurchaseController;
use Gimt\Admin\Vendors\VendorController;
use Gimt\Core\Router;
use Gimt\Support\Auth;

return static function (Router $r): void {
    $r->group('/admin', [], static function (Router $r): void {
        $r->post('/login', [SessionController::class, 'login']);

        $r->group('', [Auth::requireAdmin()], static function (Router $r): void {
            $r->post('/logout', [SessionController::class, 'logout']);
            $r->get('/me', [SessionController::class, 'me']);
            $r->post('/password', [SessionController::class, 'password']);
            $r->get('/options', [OptionsController::class, 'show']);
        });

        $r->group('', [Auth::requireAdmin('dashboard', 'view')], static function (Router $r): void {
            $r->get('/dashboard', [DashboardController::class, 'show']);
            $r->get('/search', [DashboardController::class, 'search']);
            $r->get('/notifications', [DashboardController::class, 'notifications']);
            $r->post('/notifications/read', [DashboardController::class, 'markRead']);
        });

        $r->group('/products', [Auth::requireAdmin('products')], static function (Router $r): void {
            $r->get('', [ProductController::class, 'index']);
            $r->post('', [ProductController::class, 'store']);
            $r->get('/export', [ProductController::class, 'export']);
            $r->post('/import', [ProductController::class, 'import']);
            $r->post('/bulk', [ProductController::class, 'bulk']);
            $r->get('/{id:int}', [ProductController::class, 'show']);
            $r->put('/{id:int}', [ProductController::class, 'update']);
            $r->delete('/{id:int}', [ProductController::class, 'destroy']);
            $r->post('/{id:int}/duplicate', [ProductController::class, 'duplicate']);
        });

        $r->group('', [Auth::requireAdmin('categories')], static function (Router $r): void {
            $r->get('/categories', [CategoryController::class, 'index']);
            $r->post('/categories', [CategoryController::class, 'store']);
            $r->post('/categories/reorder', [CategoryController::class, 'reorder']);
            $r->put('/categories/{id:int}', [CategoryController::class, 'update']);
            $r->delete('/categories/{id:int}', [CategoryController::class, 'destroy']);

            $r->get('/collections', [CollectionController::class, 'index']);
            $r->post('/collections', [CollectionController::class, 'store']);
            $r->get('/collections/{id:int}', [CollectionController::class, 'show']);
            $r->put('/collections/{id:int}', [CollectionController::class, 'update']);
            $r->delete('/collections/{id:int}', [CollectionController::class, 'destroy']);

            $r->get('/terms', [TermController::class, 'index']);
            $r->post('/terms', [TermController::class, 'store']);
            $r->put('/terms/{id:int}', [TermController::class, 'update']);
            $r->delete('/terms/{id:int}', [TermController::class, 'destroy']);
        });

        $r->group('', [Auth::requireAdmin('books')], static function (Router $r): void {
            $r->get('/brands', [BrandController::class, 'index']);
            $r->post('/brands', [BrandController::class, 'store']);
            $r->put('/brands/{id:int}', [BrandController::class, 'update']);
            $r->delete('/brands/{id:int}', [BrandController::class, 'destroy']);

            $r->get('/authors', [AuthorController::class, 'index']);
            $r->post('/authors', [AuthorController::class, 'store']);
            $r->put('/authors/{id:int}', [AuthorController::class, 'update']);
            $r->delete('/authors/{id:int}', [AuthorController::class, 'destroy']);

            $r->get('/isbn', [IsbnController::class, 'index']);
            $r->patch('/isbn/{id:int}', [IsbnController::class, 'update']);

            $r->get('/ebooks/files', [EbookController::class, 'index']);
            $r->post('/ebooks/files', [EbookController::class, 'store']);
            $r->patch('/ebooks/files/{id:int}', [EbookController::class, 'update']);
            $r->delete('/ebooks/files/{id:int}', [EbookController::class, 'destroy']);
        });

        $r->group('/inventory', [Auth::requireAdmin('inventory')], static function (Router $r): void {
            $r->get('', [InventoryController::class, 'index']);
            $r->get('/movements', [InventoryController::class, 'movements']);
            $r->post('/adjust', [InventoryController::class, 'adjust']);
            $r->patch('/{id:int}', [InventoryController::class, 'threshold']);
        });

        $r->group('', [Auth::requireAdmin('vendors')], static function (Router $r): void {
            $r->get('/purchases', [PurchaseController::class, 'index']);
            $r->post('/purchases', [PurchaseController::class, 'store']);
            $r->get('/purchases/{id:int}', [PurchaseController::class, 'show']);
            $r->put('/purchases/{id:int}', [PurchaseController::class, 'update']);
            $r->post('/purchases/{id:int}/receive', [PurchaseController::class, 'receive']);
            $r->post('/purchases/{id:int}/cancel', [PurchaseController::class, 'cancel']);

            $r->get('/vendors', [VendorController::class, 'index']);
            $r->post('/vendors', [VendorController::class, 'store']);
            $r->get('/vendors/{id:int}', [VendorController::class, 'show']);
            $r->put('/vendors/{id:int}', [VendorController::class, 'update']);
        });

        $r->group('/media', [Auth::requireAdmin(['products', 'cms', 'books', 'categories'])], static function (Router $r): void {
            $r->get('', [MediaController::class, 'index']);
            $r->post('', [MediaController::class, 'store']);
            $r->delete('/{id:int}', [MediaController::class, 'destroy']);
        });
    });
};
