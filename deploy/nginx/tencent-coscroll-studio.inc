# Include inside the Tencent HTTPS server alongside tencent-coscroll-origin.inc.
location = /CoScroll/studio {
    if ($nine_public_host != tongye.me) { return 404; }
    absolute_redirect off;
    return 308 /CoScroll/studio/;
}

location ^~ /CoScroll/studio/ {
    allow 47.103.120.24;
    allow 127.0.0.1;
    deny all;
    if ($nine_public_host != tongye.me) { return 404; }
    proxy_pass http://127.0.0.1:4386;
    proxy_set_header Host tongye.me;
    proxy_set_header X-Forwarded-Proto https;
    proxy_cache off;
    proxy_buffering off;
    client_max_body_size 2m;
    add_header Strict-Transport-Security "max-age=31536000" always;
}
