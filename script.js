// Quick runtime diagnostics
console.log('CertifyPro renderer script loading');
window.addEventListener('error', (e) => {
    console.error('Uncaught error:', e && (e.error || e.message) || e);
});
window.addEventListener('unhandledrejection', (e) => {
    console.error('UnhandledRejection:', e && e.reason || e);
});

// Ensure vendor libraries are loaded (tries local vendor/ then falls back to CDN)
function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load ' + src));
        document.head.appendChild(s);
    });
}

// Non-blocking vendor error UI
function showVendorNotice(message) {
    let el = document.getElementById('vendorNotice');
    if (!el) {
        el = document.createElement('div');
        el.id = 'vendorNotice';
        el.style.position = 'fixed';
        el.style.top = '12px';
        el.style.left = '50%';
        el.style.transform = 'translateX(-50%)';
        el.style.background = '#fff3cd';
        el.style.color = '#856404';
        el.style.border = '1px solid #ffeeba';
        el.style.padding = '10px 14px';
        el.style.zIndex = 9999;
        el.style.borderRadius = '6px';
        el.style.boxShadow = '0 2px 6px rgba(0,0,0,0.08)';
        document.body.appendChild(el);
    }
    el.innerHTML = `<strong>Library load failed:</strong> ${message} <button id="vendorRetry" style="margin-left:12px;padding:4px 8px;">Retry</button>`;
    document.getElementById('vendorRetry').onclick = async () => {
        el.innerText = 'Retrying...';
        try { await ensureVendors(); el.remove(); } catch (e) { el.innerText = 'Retry failed. Check network or vendor files.'; }
    };
}

async function ensureVendors() {
    try {
        if (!window.XLSX) {
            try { await loadScript('vendor/xlsx.full.min.js'); console.log('Loaded vendor/xlsx.full.min.js'); }
            catch (e) { console.warn(e); await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); }
        }
        if (!window.jsPDF && !(window.jspdf && window.jspdf.jsPDF)) {
            try { await loadScript('vendor/jspdf.umd.min.js'); console.log('Loaded vendor/jspdf.umd.min.js'); }
            catch (e) { console.warn(e); await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); }
        }
    } catch (err) {
        console.error('Vendor load error:', err);
        try {
            showVendorNotice('Please ensure vendor files exist or you are online.');
        } catch (e) {
            console.error('Failed to show vendor notice UI', e);
        }
    }
}

// kick off vendor loading immediately
ensureVendors();

// --- 1. SELECTORS & STATE ---
const canvas = document.getElementById('certificateCanvas'), ctx = canvas.getContext('2d');
const imageUpload = document.getElementById('imageUpload'), excelUpload = document.getElementById('excelUpload');
const previewList = document.getElementById('previewList'), previewCount = document.getElementById('preview-count');
const prevBtn = document.getElementById('prevBtn'), nextBtn = document.getElementById('nextBtn');
const currentName = document.getElementById('current-name');
const certModeSelect = document.getElementById('certMode');

const defaultSettings = {
    xPosEN: 500, yPosEN: 440, xPosAR: 1000, yPosAR: 440,
    fontSize: 30, fontSizeAR: 30, fontColor: "#000000",
    fontFamily: "Arial", fontFamilyAR: "Amiri",
    boldLatin: false, boldArabic: false, italicLatin: false, italicArabic: false
};

let certificateImage = null, studentNames = [], currentStudentIndex = 0;
let isDragging = false, dragTarget = null;
let currentLang = 'en';
const AR_SIZE_MULTIPLIER = 1.4;
const AR_MIN_SIZE = 22;

// --- 2. BILINGUAL DICTIONARY ---
const translations = {
    en: {
        studentList: "Student List", uploadPrompt: "Upload Excel to see list",
        noTemplate: "No Template Loaded", prev: "Prev", next: "Next",
        uploadTemplate: "1. Upload Template", uploadData: "2. Upload Data",
        certificateMode: "CERTIFICATE MODE", singleName: "Single Name",
        doubleName: "Double Name (EN + AR)", textSettings: "Style Settings",
        englishStyle: "English Style", arabicStyle: "Arabic Style",
        fontSelection: "Font Search & Color", applyToAll: "Apply Style to All Students",
        generate: "Generate PDF", generating: "Generating...", saveTemplate: "Save Template", reset: "Reset",
        successFound: "Success! Found {n} students.", confirmReset: "Are you sure you want to reset? This clears everything.",
        libError: "PDF library not loaded. Please check your internet connection or library files.",
        excelLibError: "Excel library (SheetJS) is not fully loaded. Check your script tags."
    },
    ar: {
        studentList: "قائمة الطلاب", uploadPrompt: "ارفع ملف إكسل لإظهار القائمة",
        noTemplate: "لم يتم تحميل قالب", prev: "السابق", next: "التالي",
        uploadTemplate: "١. رفع قالب الشهادة", uploadData: "٢. رفع البيانات",
        certificateMode: "وضع الشهادة", singleName: "اسم واحد",
        doubleName: "اسمان (إنجليزي + عربي)", textSettings: "إعدادات النمط",
        englishStyle: "تنسيق الإنجليزي", arabicStyle: "تنسيق العربي",
        fontSelection: "الخط واللون", applyToAll: "تطبيق التنسيق على الكل",
        generate: "إنشاء ملف PDF", generating: "جاري الإنشاء...", saveTemplate: "حفظ القالب", reset: "إعادة ضبط",
        successFound: "تم بنجاح! تم العثور على {n} طلاب.", confirmReset: "هل أنت متأكد من إعادة الضبط؟ سيتم مسح كل شيء.",
        libError: "لم يتم تحميل مكتبة PDF. يرجى التحقق من الملفات أو الاتصال بالانترنت.",
        excelLibError: "مكتبة Excel غير محملة بالكامل. يرجى التحقق من الملفات."
    }
};

// --- 3. LANGUAGE LOGIC ---
function setLanguage(lang) {
    currentLang = lang;
    document.body.classList.toggle('rtl', lang === 'ar');
    document.getElementById('enBtn').classList.toggle('active', lang === 'en');
    document.getElementById('arBtn').classList.toggle('active', lang === 'ar');

    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[lang][key]) el.innerText = translations[lang][key];
    });
    draw();
}

// --- 4. EXCEL PARSING ---
excelUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const xlsxLib = window.XLSX;
    if (!xlsxLib || typeof xlsxLib.read !== 'function') {
        alert(translations[currentLang].excelLibError);
        return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
        try {
            const data = new Uint8Array(ev.target.result);
            const workbook = xlsxLib.read(data, {type: 'array'});
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const rows = xlsxLib.utils.sheet_to_json(sheet, {header: 1});

            let enColIndex = -1, arColIndex = -1;
            const enRegex = /\bname\b/i, arRegex = /(اسم|الإسم|الأسماء|الاسماء)/;

            for (let i = 0; i < Math.min(rows.length, 20); i++) {
                if (!rows[i]) continue;
                rows[i].forEach((cell, index) => {
                    const cellVal = String(cell || "");
                    if (enColIndex === -1 && enRegex.test(cellVal)) enColIndex = index;
                    if (arColIndex === -1 && arRegex.test(cellVal)) arColIndex = index;
                });
                if (enColIndex !== -1 || arColIndex !== -1) break;
            }

            if (enColIndex === -1) enColIndex = 0;
            if (arColIndex === -1) arColIndex = 1;

            studentNames = rows.map(row => ({
                en: String(row[enColIndex] || "").trim(),
                ar: String(row[arColIndex] || "").trim(),
                settings: JSON.parse(JSON.stringify(defaultSettings))
            })).filter(s => (s.en || s.ar) && !enRegex.test(s.en) && !arRegex.test(s.ar));

            if (studentNames.length > 0) {
                selectStudent(0);
                alert(translations[currentLang].successFound.replace("{n}", studentNames.length));
            }
        } catch (err) {
            console.error(err);
            alert("Error reading Excel: " + err.message);
        }
    };
    reader.readAsArrayBuffer(file);
});

// --- 5. DRAWING ENGINE ---
function draw() {
    if (!certificateImage) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(certificateImage, 0, 0);

    const student = studentNames[currentStudentIndex];
    if (student) {
        const s = student.settings;
        const mode = certModeSelect.value;
        ctx.fillStyle = s.fontColor;

        if (mode === 'double') {
            renderText(student.en, s.xPosEN, s.yPosEN, s.fontSize, s.fontFamily, s.boldLatin, s.italicLatin, 'en');
            renderText(student.ar, s.xPosAR, s.yPosAR, s.fontSizeAR, s.fontFamilyAR, s.boldArabic, s.italicArabic, 'ar');
        } else {
            if (currentLang === 'ar' && student.ar) {
                renderText(student.ar, s.xPosAR, s.yPosAR, s.fontSizeAR, s.fontFamilyAR, s.boldArabic, s.italicArabic, 'ar');
            } else if (student.en) {
                renderText(student.en, s.xPosEN, s.yPosEN, s.fontSize, s.fontFamily, s.boldLatin, s.italicLatin, 'en');
            } else {
                renderText(student.ar, s.xPosAR, s.yPosAR, s.fontSizeAR, s.fontFamilyAR, s.boldArabic, s.italicArabic, 'ar');
            }
        }
    }
}

function getDrawSize(size, type) {
    let drawSize = (type === 'ar') ? Math.round(size * AR_SIZE_MULTIPLIER) : size;
    if (type === 'ar') drawSize = Math.max(drawSize, AR_MIN_SIZE);
    return drawSize;
}

function getTextBounds(text, x, y, size, font, isBold, isItalic, type, align) {
    const style = isItalic ? 'italic' : 'normal';
    const weight = isBold ? 'bold' : 'normal';
    const drawSize = getDrawSize(size, type);
    ctx.save();
    setCtxFont(drawSize, font, weight, style, type);
    const safeText = text && String(text).trim() ? text : 'Sample';
    const metrics = ctx.measureText(safeText);
    ctx.restore();
    const width = Math.max(40, Math.ceil(metrics.width));
    const height = Math.max(18, Math.ceil(drawSize));
    const top = y - Math.round(height / 2);
    const bottom = y + Math.round(height / 2);

    if (align === 'right') {
        return { left: x - width, right: x, top, bottom, width, height };
    }
    return { left: x, right: x + width, top, bottom, width, height };
}

function renderText(text, x, y, size, font, isBold, isItalic, type) {
    if (!text || text === "" || text === "undefined") return;
    const style = isItalic ? 'italic' : 'normal';
    const weight = isBold ? 'bold' : 'normal';
    const drawSize = getDrawSize(size, type);
    const align = (type === 'ar') ? 'right' : 'left';

    ctx.save();
    setCtxFont(drawSize, font, weight, style, type);
    ctx.textAlign = align;

    if (type === 'ar') {
        try {
            const strokeColor = getContrastStroke(ctx.fillStyle || '#000000');
            ctx.lineWidth = Math.max(1, Math.round(drawSize * 0.04));
            ctx.strokeStyle = strokeColor.replace(/rgba\((\d+,\s*\d+,\s*\d+),\s*[^)]+\)/, 'rgba($1,0.95)') || 'rgba(0,0,0,0.95)';
            ctx.strokeText(text, x, y);
        } catch (e) {
            // silent
        }
    }

    ctx.fillText(text, x, y);
    ctx.restore();

    if (isDragging && dragTarget === type) {
        const bounds = getTextBounds(text, x, y, size, font, isBold, isItalic, type, align);
        ctx.strokeStyle = (type === 'en') ? '#3b82f6' : '#f59e0b';
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(bounds.left, bounds.top, bounds.width, bounds.height);
        ctx.setLineDash([]);
    }
}

function applyDefaultAnchors(templateWidth) {
    if (!templateWidth) return;
    const leftMargin = Math.round(templateWidth * 0.18);
    const rightMargin = Math.round(templateWidth * 0.82);
    defaultSettings.xPosEN = leftMargin;
    defaultSettings.xPosAR = rightMargin;

    if (studentNames.length) {
        studentNames.forEach(s => {
            if (!s.settings) return;
            if (s.settings.xPosEN === 500) s.settings.xPosEN = leftMargin;
            if (s.settings.xPosAR === 500 || s.settings.xPosAR === 1000) s.settings.xPosAR = rightMargin;
        });
    }
}

// --- 6. CONTROLS SYNC ---
function centerText(type) {
    if (!studentNames.length || !certificateImage) return;
    const s = studentNames[currentStudentIndex].settings;
    const text = (type === 'en') ? (studentNames[currentStudentIndex].en || '') : (studentNames[currentStudentIndex].ar || '');
    const size = (type === 'en') ? s.fontSize : s.fontSizeAR;
    const font = (type === 'en') ? s.fontFamily : s.fontFamilyAR;
    const isBold = (type === 'en') ? s.boldLatin : s.boldArabic;
    const isItalic = (type === 'en') ? s.italicLatin : s.italicArabic;
    const align = (type === 'ar') ? 'right' : 'left';
    const bounds = getTextBounds(text, 0, 0, size, font, isBold, isItalic, type, align);
    const canvasCssWidth = canvas.width / (window.devicePixelRatio || 1);
    const leftEdge = Math.max(0, Math.round((canvasCssWidth - bounds.width) / 2));
    const newX = (align === 'right') ? leftEdge + bounds.width : leftEdge;
    if (type === 'en') s.xPosEN = newX; else s.xPosAR = newX;
    draw();
}

certModeSelect.addEventListener('change', draw);

function selectStudent(index) {
    if (index < 0 || index >= studentNames.length) return;
    currentStudentIndex = index;
    const s = studentNames[index].settings;
    document.getElementById('fontSize').value = s.fontSize;
    document.getElementById('fontSizeAR').value = s.fontSizeAR;
    document.getElementById('fontFamily').value = s.fontFamily;
    document.getElementById('fontFamilyAR').value = s.fontFamilyAR;
    document.getElementById('boldLatin').checked = s.boldLatin;
    document.getElementById('italicLatin').checked = s.italicLatin;
    document.getElementById('boldArabic').checked = s.boldArabic;
    document.getElementById('italicArabic').checked = s.italicArabic;
    document.getElementById('fontColor').value = s.fontColor;
    currentName.innerText = `${studentNames[index].en || '---'} / ${studentNames[index].ar || '---'}`;
    updatePreviewList();
    draw();
}

function updateFromUI() {
    if (!studentNames[currentStudentIndex]) return;
    const s = studentNames[currentStudentIndex].settings;
    s.fontSize = parseInt(document.getElementById('fontSize').value) || 30;
    s.fontSizeAR = parseInt(document.getElementById('fontSizeAR').value) || 30;
    s.fontFamily = document.getElementById('fontFamily').value;
    s.fontFamilyAR = document.getElementById('fontFamilyAR').value;
    s.boldLatin = document.getElementById('boldLatin').checked;
    s.italicLatin = document.getElementById('italicLatin').checked;
    s.boldArabic = document.getElementById('boldArabic').checked;
    s.italicArabic = document.getElementById('italicArabic').checked;
    s.fontColor = document.getElementById('fontColor').value;
    draw();
}

// --- 7. DRAG LOGIC ---
canvas.addEventListener('mousedown', (e) => {
    if (!studentNames.length) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left);
    const my = (e.clientY - rect.top);
    const s = studentNames[currentStudentIndex].settings;

    const enText = studentNames[currentStudentIndex].en || '';
    const arText = studentNames[currentStudentIndex].ar || '';

    const enBounds = getTextBounds(enText, s.xPosEN, s.yPosEN, s.fontSize, s.fontFamily, s.boldLatin, s.italicLatin, 'en', 'left');
    const arBounds = getTextBounds(arText, s.xPosAR, s.yPosAR, s.fontSizeAR, s.fontFamilyAR, s.boldArabic, s.italicArabic, 'ar', 'right');

    if (mx >= enBounds.left && mx <= enBounds.right && my >= enBounds.top && my <= enBounds.bottom) {
        isDragging = true; dragTarget = 'en';
    } else if (mx >= arBounds.left && mx <= arBounds.right && my >= arBounds.top && my <= arBounds.bottom) {
        isDragging = true; dragTarget = 'ar';
    }
});

window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const rect = canvas.getBoundingClientRect();
    const mx = Math.round((e.clientX - rect.left));
    const my = Math.round((e.clientY - rect.top));
    const s = studentNames[currentStudentIndex].settings;
    if (dragTarget === 'en') { s.xPosEN = mx; s.yPosEN = my; }
    else { s.xPosAR = mx; s.yPosAR = my; }
    draw();
});

window.addEventListener('mouseup', () => { isDragging = false; dragTarget = null; draw(); });

// --- 8. FONTS POPULATE ---
function populateFonts() {
    const latinFonts = {
        "Formal": [
            "Times New Roman", "Georgia", "Garamond", "Palatino Linotype", "Book Antiqua", "Baskerville",
            "Didot", "Bodoni MT", "Cambria", "Constantia", "Perpetua", "Rockwell", "Hoefler Text", "Minion Pro"
        ],
        "Serif": [
            "Merriweather", "Playfair Display", "Crimson Text", "Libre Baskerville", "Cardo", "Spectral",
            "Cormorant Garamond", "Noto Serif", "Source Serif Pro", "Lora", "PT Serif", "EB Garamond", "Alegreya", "Domine"
        ],
        "Sans": [
            "Arial", "Helvetica", "Verdana", "Tahoma", "Trebuchet MS", "Calibri", "Segoe UI", "Roboto",
            "Open Sans", "Lato", "Montserrat", "Source Sans Pro", "PT Sans", "Noto Sans"
        ],
        "Modern": [
            "Futura", "Avenir", "Avenir Next", "Century Gothic", "Gill Sans", "Franklin Gothic Medium", "Optima",
            "Ropa Sans", "Raleway", "Quicksand", "Nunito", "Poppins", "Karla", "Work Sans"
        ],
        "Elegant": [
            "Cinzel", "Cormorant", "Goudy Old Style", "Copperplate", "Trajan Pro", "Didact Gothic", "Vollkorn",
            "Prata", "Marcellus", "Neuton", "Josefin Slab", "Libre Caslon Text", "Playfair", "Bitter"
        ],
        "Calligraphy": [
            "Great Vibes", "Allura", "Alex Brush", "Dancing Script", "Pacifico", "Sacramento", "Tangerine",
            "Satisfy", "Parisienne", "Cookie", "Yellowtail", "Italianno", "Mr De Haviland", "Pinyon Script", "Rochester"
        ],
        "Display": [
            "Impact", "Bebas Neue", "Oswald", "Anton", "Abril Fatface", "Bangers", "Fredoka One", "Lobster",
            "Black Ops One", "Luckiest Guy", "Righteous", "Baloo 2", "Alfa Slab One", "Permanent Marker", "Monoton"
        ]
    };

    const arabicFonts = {
        "Arabic - Professional": [
            "Amiri", "Almarai", "Cairo", "Tajawal", "Noto Sans Arabic", "Noto Naskh Arabic", "Scheherazade New",
            "Reem Kufi", "Lateef", "Aref Ruqaa", "Kufam", "Markazi Text", "Mirza", "El Messiri", "Harmattan",
            "Mada", "Changa", "Jomhuria", "Rakkas", "Sakkal Majalla", "Traditional Arabic", "Simplified Arabic", "Andalus"
        ]
    };

    const selectEN = document.getElementById('fontFamily');
    const selectAR = document.getElementById('fontFamilyAR');
    if (!selectEN || !selectAR) return;

    selectEN.innerHTML = '';
    for (const [groupName, fonts] of Object.entries(latinFonts)) {
        const group = document.createElement('optgroup');
        group.label = groupName;
        fonts.forEach(font => {
            const option = new Option(font, font);
            option.style.fontFamily = `"${font}", sans-serif`;
            group.appendChild(option);
        });
        selectEN.appendChild(group);
    }

    selectAR.innerHTML = '';
    for (const [groupName, fonts] of Object.entries(arabicFonts)) {
        const group = document.createElement('optgroup');
        group.label = groupName;
        fonts.forEach(font => {
            const option = new Option(font, font);
            option.style.fontFamily = `"${font}", sans-serif`;
            group.appendChild(option);
        });
        selectAR.appendChild(group);
    }
}

// --- 9. PDF & TEMPLATE ---
imageUpload.addEventListener('change', (e) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
        certificateImage = new Image();
        certificateImage.onload = () => {
            const ratio = window.devicePixelRatio || 1;
            const w = certificateImage.width;
            const h = certificateImage.height;
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
            canvas.style.width = w + 'px';
            canvas.style.height = h + 'px';
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.imageSmoothingEnabled = true;
            applyDefaultAnchors(w);
            draw();
        };
        certificateImage.src = ev.target.result;
    };
    reader.readAsDataURL(e.target.files[0]);
});

document.getElementById('downloadBtn').onclick = async () => {
    if (!certificateImage || !studentNames.length) return alert("Upload template and data first.");

    let jspdfLib = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : (window.jsPDF ? window.jsPDF : null);

    if (!jspdfLib) {
        return alert(translations[currentLang].libError);
    }

    const btn = document.getElementById('downloadBtn');
    const originalText = btn.innerText;
    btn.innerText = translations[currentLang].generating;
    btn.disabled = true;

    try {
        const displayW = (certificateImage && certificateImage.width) ? certificateImage.width : canvas.width;
        const displayH = (certificateImage && certificateImage.height) ? certificateImage.height : canvas.height;
        const pdf = new jspdfLib({
            orientation: displayW > displayH ? 'l' : 'p',
            unit: 'px',
            format: [displayW, displayH]
        });

        for (let i = 0; i < studentNames.length; i++) {
            currentStudentIndex = i;
            draw();
            if (i > 0) pdf.addPage([displayW, displayH]);
            pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, displayW, displayH);
        }
        pdf.save('Certificates.pdf');
    } catch (err) {
        console.error(err);
        alert("Error generating PDF: " + err.message);
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
        selectStudent(0);
    }
};

document.getElementById('applyAllBtn').onclick = () => {
    if (!studentNames.length) return;
    const master = JSON.parse(JSON.stringify(studentNames[currentStudentIndex].settings));
    studentNames.forEach(s => s.settings = JSON.parse(JSON.stringify(master)));
    alert("Applied to all!");
};

document.getElementById('saveTemplateBtn').onclick = () => {
    if (!studentNames[currentStudentIndex]) return;
    localStorage.setItem('certifyPro_template', JSON.stringify(studentNames[currentStudentIndex].settings));
    alert("Template Saved!");
};

document.getElementById('resetBtn').onclick = () => {
    if (confirm(translations[currentLang].confirmReset)) {
        localStorage.removeItem('certifyPro_template');
        location.reload();
    }
};

function updatePreviewList() {
    previewCount.innerText = studentNames.length;
    previewList.innerHTML = "";
    studentNames.forEach((s, i) => {
        const div = document.createElement('div');
        div.className = `preview-item ${i === currentStudentIndex ? 'active' : ''}`;
        div.innerText = `#${i + 1} ${s.en || s.ar}`;
        div.onclick = () => selectStudent(i);
        previewList.appendChild(div);
    });
}

// --- 10. FINAL INITIALIZATION ---
async function ensureFontsLoaded() {
    const fontFamilies = [
        'Almarai', 'Amiri', 'Cairo', 'Tajawal', 'Scheherazade New',
        'Arial', 'Georgia', 'Times New Roman', 'Roboto', 'Open Sans', 'Montserrat'
    ];

    try {
        const loads = fontFamilies.map(f => document.fonts.load(`16px "${f}"`));
        await Promise.all(loads.concat([document.fonts.ready]));
    } catch (e) {
        console.warn('Font loading warning:', e);
    }
}

function arabicFontStack() {
    return '"Almarai", "Cairo", "Tajawal", "Amiri", "Scheherazade New", sans-serif';
}

function latinFontStack() {
    return '"Arial", "Helvetica", sans-serif';
}

function setCtxFont(size, family, weight, style, type) {
    let fam;
    if (type === 'ar') {
        fam = family ? `"${family}", ${arabicFontStack()}` : arabicFontStack();
        ctx.direction = 'rtl';
    } else {
        fam = family ? `"${family}", ${latinFontStack()}` : latinFontStack();
        ctx.direction = 'ltr';
    }
    ctx.textBaseline = 'middle';
    ctx.font = `${style} ${weight} ${size}px ${fam}`;
}

function hexToRgb(hex) {
    if (!hex) return null;
    if (hex.startsWith('rgb')) {
        const m = hex.match(/(\d+),\s*(\d+),\s*(\d+)/);
        if (m) return { r: +m[1], g: +m[2], b: +m[3] };
        return null;
    }
    const h = hex.replace('#', '');
    if (h.length === 3) {
        return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16) };
    }
    if (h.length === 6) {
        return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
    }
    return null;
}

function getContrastStroke(fillColor) {
    const rgb = hexToRgb(String(fillColor));
    if (!rgb) return 'rgba(0,0,0,0.6)';
    const luminance = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
    return luminance > 0.6 ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
}

window.onload = async () => {
    await ensureFontsLoaded();
    populateFonts();
    setLanguage('en');
    const saved = localStorage.getItem('certifyPro_template');
    if (saved) {
        try {
            const parsedSaved = JSON.parse(saved);
            if (parsedSaved.fontFamilyEN && !parsedSaved.fontFamily) parsedSaved.fontFamily = parsedSaved.fontFamilyEN;
            Object.assign(defaultSettings, parsedSaved);
            setTimeout(() => {
                if (parsedSaved.fontFamily) document.getElementById('fontFamily').value = parsedSaved.fontFamily;
                if (parsedSaved.fontFamilyAR) document.getElementById('fontFamilyAR').value = parsedSaved.fontFamilyAR;
            }, 100);
        } catch (e) { console.error(e); }
    }
    document.querySelectorAll('.editor-panel input, .editor-panel select').forEach(el => el.addEventListener('input', updateFromUI));
    prevBtn.onclick = () => selectStudent(currentStudentIndex - 1);
    nextBtn.onclick = () => selectStudent(currentStudentIndex + 1);
};