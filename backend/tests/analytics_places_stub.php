<?php
declare(strict_types=1);

/**
 * Stands in for download.db-ip.com: serves the files of the folder STUB_FILES by their name, and writes down what was asked.
 * A file "….short" is announced longer than it is; what is missing is a page with 404.
 */
$name = basename(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
$folder = getenv('STUB_FILES');
file_put_contents("$folder/asked.txt", "$name\n", FILE_APPEND);
if (is_file("$folder/$name.short")) {
    header('Content-Length: 999999');
    readfile("$folder/$name.short");
} elseif (is_file("$folder/$name")) {
    header('Content-Type: application/gzip');
    header('Content-Length: ' . filesize("$folder/$name"));
    readfile("$folder/$name");
} else {
    http_response_code(404);
    echo '<html>Not found</html>';
}
