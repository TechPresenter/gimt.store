<?php
declare(strict_types=1);

use Gimt\Core\Router;
use Gimt\Store\Catalog\BrowseController;
use Gimt\Store\Catalog\ProductController;
use Gimt\Store\Catalog\SearchController;
use Gimt\Store\Content\ContentController;
use Gimt\Store\Enquiries\EnquiryController;
use Gimt\Store\Enquiries\QuoteController;
use Gimt\Store\Reviews\ReviewController;
use Gimt\Store\Seo\SeoController;
use Gimt\Support\Auth;
use Gimt\Support\Features;

return static function (Router $r): void {
    $r->get('/home', [ContentController::class, 'home']);
    $r->get('/offers', [ContentController::class, 'offers'], [Features::need('offers')]);
    $r->get('/coupons', [ContentController::class, 'coupons']);
    $r->get('/pages/{slug}', [ContentController::class, 'page']);
    $r->get('/blog', [ContentController::class, 'posts'], [Features::need('blog')]);
    $r->get('/blog/{slug}', [ContentController::class, 'post'], [Features::need('blog')]);
    $r->get('/faqs', [ContentController::class, 'faqs'], [Features::need('help')]);

    $r->get('/products', [ProductController::class, 'index']);
    $r->get('/products/by-ids', [ProductController::class, 'byIds']);
    $r->get('/products/{slug}', [ProductController::class, 'show']);
    $r->get('/products/{slug}/related', [ProductController::class, 'related'], [Features::orEmpty('related_products')]);
    $r->get('/products/{slug}/bought-together', [ProductController::class, 'boughtTogether'], [Features::orEmpty('bought_together')]);
    $r->get('/products/{slug}/sample', [ProductController::class, 'sample'], [Features::need('samples')]);
    $r->post('/products/{slug}/view', [ProductController::class, 'view']);
    $r->get('/products/{slug}/reviews', [ReviewController::class, 'index'], [Features::need('reviews')]);
    $r->get('/search/suggest', [SearchController::class, 'suggest'], [Features::need('search_suggestions')]);

    $r->get('/terms', [BrowseController::class, 'terms']);
    $r->get('/terms/{type}/{slug}', [BrowseController::class, 'term']);
    $r->get('/brands', [BrowseController::class, 'brands'], [Features::need('brands')]);
    $r->get('/brands/{slug}', [BrowseController::class, 'brand'], [Features::need('brands')]);
    $r->get('/authors', [BrowseController::class, 'authors'], [Features::need('authors')]);
    $r->get('/authors/{slug}', [BrowseController::class, 'author'], [Features::need('authors')]);
    $r->get('/collections', [BrowseController::class, 'collections'], [Features::orEmpty('collections')]);
    $r->get('/collections/{slug}', [BrowseController::class, 'collection'], [Features::need('collections')]);

    $r->post('/newsletter', [EnquiryController::class, 'subscribe'], [Features::need('newsletter')]);
    $r->post('/newsletter/unsubscribe', [EnquiryController::class, 'unsubscribe']);
    $r->post('/contact', [EnquiryController::class, 'contact'], [Features::need('contact_form')]);
    $r->post('/vendors/apply', [EnquiryController::class, 'vendor'], [Features::need('vendor_applications')]);
    $r->post('/bulk-quotes', [QuoteController::class, 'store'], [Features::need('bulk_orders')]);

    $r->group('', [Auth::requireUser()], static function (Router $r): void {
        $r->post('/products/{slug}/reviews', [ReviewController::class, 'store'], [Features::need('review_writing')]);
        $r->get('/account/reviews', [ReviewController::class, 'mine'], [Features::need('reviews')]);
        $r->get('/account/quotes', [QuoteController::class, 'mine']);
        $r->post('/account/quotes/{number}/respond', [QuoteController::class, 'respond']);
    });
};
