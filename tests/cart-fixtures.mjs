export function summary(count, total, rows = "") {
    return `<div class="miglog-cart-middleContent">${rows}</div>
        <span class="miglog-cart-summary-itemnum">${count}</span>
        <div class="miglog-cart-summary-totalprice">${total}<span>₪</span></div>`;
}

export function row(code, method, qty, price) {
    return `<div class="miglog-cart-prod-wrp">
        <div class="miglog-prod" data-entry-qty="${qty}" data-product-code="${code}">
            <div class="miglog-prod-name"><a>Test &amp; sample</a></div>
            <input name="qty" value="${qty}" data-miglog-sellingmethod="${method}">
            <input name="comment" value="private">
            <div class="miglog-prod-totalPrize">${price}<span>₪</span></div>
        </div></div>`;
}
