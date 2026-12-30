<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Uploads;
use Throwable;

/** Files of digital products. They stay outside the web root and are never linked from here. */
final class EbookController
{
    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('f.title', 'f.original_name', 'p.name', 'p.sku')
            ->filter('f.product_id', $request->int('product_id'))
            ->sort(['newest' => 'f.id DESC', 'title' => 'f.title, f.id', 'size' => 'f.size_bytes DESC, f.id'], 'newest')
            ->respond(DigitalFiles::COLUMNS, DigitalFiles::FROM, DigitalFiles::shape(...));
    }

    public function store(Request $request): Response
    {
        $file = $request->file('file') ?? throw ApiException::validation(['file' => 'Choose a file to upload.']);
        $input = $request->validate(['product_id' => 'required|int', 'title' => 'string|max:200', 'is_sample' => 'bool']);
        $product = Write::find('products', $input['product_id'], 'product');
        if ($product['type'] !== 'digital') {
            throw ApiException::validation(['product_id' => 'Files can only be added to digital products.']);
        }
        $stored = Uploads::ebook($file);
        try {
            $id = Write::run($request, 'ebook.upload', null, "Uploaded {$stored['original_name']} for {$product['name']}", static fn (): int => Db::insert('digital_files', $stored + [
                'product_id' => $product['id'],
                'title' => $input['title'] ?? $product['name'],
                'is_sample' => $input['is_sample'],
                'sort_order' => Db::value('SELECT COUNT(*) FROM digital_files WHERE product_id = ?', [$product['id']]),
            ]));
        } catch (Throwable $e) {
            Uploads::deleteEbook($stored['storage_path']);
            throw $e;
        }
        ContentChange::products([$product['id']]);
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $file = Write::find('digital_files', $id, 'file');
        $input = $request->validate(['title' => 'required|string|max:200', 'is_sample' => 'bool', 'is_active' => 'bool'], partial: true);
        $title = $input['title'] ?? $file['title'];
        Write::run($request, 'ebook.update', $id, "Updated file $title", static fn () => self::keepingDownloads($file, static fn (): int => Db::update('digital_files', $input, ['id' => $id])));
        ContentChange::products([$file['product_id']]);
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $file = Write::find('digital_files', $id, 'file');
        Write::run($request, 'ebook.delete', $id, "Deleted file {$file['title']}", static fn () => self::keepingDownloads($file, static fn (): int => Db::delete('digital_files', ['id' => $id])));
        Uploads::deleteEbook($file['storage_path']);
        ContentChange::products([$file['product_id']]);
        return Response::json(['ok' => true]);
    }

    /**
     * Changes or deletes a file. Afterwards customers who paid for the e-book, alone or in a set, must still find a file
     * of it, and nothing on sale may have lost its last one. Call inside a transaction: a refusal undoes the change.
     */
    private static function keepingDownloads(array $file, callable $change): void
    {
        if ($file['is_sample'] || !$file['is_active']) {
            $change(); // buyers never had this file
            return;
        }
        $products = Downloads::openedBy($file['product_id']);
        Db::all('SELECT id FROM products WHERE id IN (' . Db::in($products) . ') ORDER BY id FOR UPDATE', $products);
        $change();
        if (Downloads::hasFile($file['product_id'])) {
            return;
        }
        if (Downloads::areSold($products)) {
            throw ApiException::conflict('Customers have bought this and it is the only file they can download. Upload the new file first.');
        }
        $onSale = Downloads::withoutFile(Db::column("SELECT id FROM products WHERE status = 'active' AND id IN (" . Db::in($products) . ')', $products));
        if ($onSale !== []) {
            throw ApiException::conflict("This is the only file of \"$onSale[0]\", which is on sale. Upload the new file first, or take the product off sale.");
        }
    }

    private static function one(int $id): array
    {
        return DigitalFiles::shape(Db::one('SELECT ' . DigitalFiles::COLUMNS . ' FROM ' . DigitalFiles::FROM . ' WHERE f.id = ?', [$id]));
    }
}
