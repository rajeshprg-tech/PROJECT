
/* =========================================================================
   CodeCraft Academic: interactive behaviour
   - Multi-step cost calculator with live INR pricing
   - Field validation (quote form and contact form)
   - Explore category buttons pre-fill the calculator
   - Request ID generation on quote submit
   - Google Apps Script integration
   ========================================================================= */

(function () {
  'use strict';

  /* ---------- Helpers ---------- */

  var $ = function (selector, context) {
    return (context || document).querySelector(selector);
  };

  var $$ = function (selector, context) {
    return Array.prototype.slice.call(
      (context || document).querySelectorAll(selector)
    );
  };

  var inr = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  });

  /* ---------- Validation ---------- */

  var RULES = {
    name: function (v) {
      return v.trim().length >= 2 ||
        'Please enter your full name.';
    },

    email: function (v) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ||
        'Please enter a valid email address.';
    },

    phone: function (v) {
      var digits = v.replace(/\D/g, '');

      return (digits.length >= 10 && digits.length <= 13) ||
        'Please enter a valid phone number.';
    },

    college: function (v) {
      return v.trim().length >= 3 ||
        'Please enter your college name.';
    },

    message: function (v) {
      return v.trim().length >= 10 ||
        'Please write at least 10 characters.';
    }
  };

  function validateInput(input) {
    var rule = RULES[input.getAttribute('data-rule')];
    var result = rule ? rule(input.value) : true;
    var valid = result === true;

    var errorEl = document.getElementById(input.id + '-error');

    input.classList.toggle('is-invalid', !valid);
    input.setAttribute('aria-invalid', valid ? 'false' : 'true');

    if (errorEl) {
      errorEl.textContent = valid ? '' : result;
    }

    return valid;
  }

  function validateAll(inputs) {
    var firstInvalid = null;

    inputs.forEach(function (input) {
      var valid = validateInput(input);

      if (!valid && !firstInvalid) {
        firstInvalid = input;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
    }

    return !firstInvalid;
  }

  /* ---------- Multi-step stepper ---------- */

  var stepPanels = $$('[data-step-panel]');
  var stepButtons = $$('[data-step-btn]');
  var currentStep = 1;

  function showStep(target, moveFocus) {
    currentStep = target;

    stepPanels.forEach(function (panel) {
      panel.hidden =
        Number(panel.getAttribute('data-step-panel')) !== target;
    });

    stepButtons.forEach(function (btn) {
      var active =
        Number(btn.getAttribute('data-step-btn')) === target;

      btn.classList.toggle('is-active', active);

      if (active) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    if (moveFocus) {
      var heading = $('#step-' + target + '-title');

      if (heading) {
        heading.focus({ preventScroll: true });
      }
    }
  }

  function stepIsValid(step) {
    if (step === 1) {
      return validateAll(
        $$('[data-rule]', $('[data-step-panel="1"]'))
      );
    }

    return true;
  }

  function goToStep(target) {
    if (target > currentStep) {
      for (var s = currentStep; s < target; s++) {
        if (!stepIsValid(s)) {
          showStep(s, true);
          return;
        }
      }
    }

    showStep(target, true);
    renderSummary();
  }

  stepButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      goToStep(Number(btn.getAttribute('data-step-btn')));
    });
  });

  $$('[data-next]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      goToStep(Number(btn.getAttribute('data-next')));
    });
  });

  $$('[data-prev]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showStep(Number(btn.getAttribute('data-prev')), true);
    });
  });

  /* ---------- Selections & live pricing ---------- */

  function getChecked(name) {
    return document.querySelector(
      'input[name="' + name + '"]:checked'
    );
  }

  function syncChoiceClasses() {
    $$('.choice, .addon').forEach(function (label) {
      var input = label.querySelector('input');

      if (input) {
        label.classList.toggle('is-selected', input.checked);
      }
    });
  }

  function computeQuote() {
    var type = getChecked('projectType');
    var language = getChecked('language');
    var domain = getChecked('domain');
    var complexity = getChecked('complexity');

    var addons = $$('input[name="addon"]:checked');

    var addonsTotal = addons.reduce(function (sum, input) {
      return sum + Number(input.getAttribute('data-price') || 0);
    }, 0);

    var rows = [
      {
        label: 'Project Type (' + type.getAttribute('data-label') + ')',
        amount: Number(type.getAttribute('data-price') || 0)
      },
      {
        label: 'Programming Language (' + language.value + ')',
        amount: Number(language.getAttribute('data-price') || 0)
      },
      {
        label: 'Domain (' + domain.value + ')',
        amount: 0
      },
      {
        label: 'Complexity (' + complexity.getAttribute('data-label') + ')',
        amount: Number(complexity.getAttribute('data-price') || 0)
      },
      {
        label: 'Additional Services (' + addons.length + ')',
        amount: addonsTotal
      }
    ];

    var total = rows.reduce(function (sum, row) {
      return sum + row.amount;
    }, 0);

    return {
      rows: rows,
      total: total,
      typeLabel: type.getAttribute('data-label'),
      language: language.value,
      domain: domain.value
    };
  }

  function fillPriceList(list, rows) {
    list.textContent = '';

    rows.forEach(function (row) {
      var wrapper = document.createElement('div');
      wrapper.className = 'price-row';

      var dt = document.createElement('dt');
      dt.textContent = row.label;

      var dd = document.createElement('dd');
      dd.textContent = inr.format(row.amount);

      wrapper.appendChild(dt);
      wrapper.appendChild(dd);

      list.appendChild(wrapper);
    });
  }

  function buildWhatsAppUrl(quote) {
    var link = $('#whatsapp-link');

    var number =
      (link && link.getAttribute('data-whatsapp-number')) || '';

    var text = 'Hi CodeCraft, I am planning a ' +
      quote.typeLabel + ' in ' +
      quote.domain + ' (' +
      quote.language + '). Estimated price: ' +
      inr.format(quote.total) + '.';

    return 'https://wa.me/' + number +
      '?text=' + encodeURIComponent(text);
  }

  function renderSummary() {
    var quote = computeQuote();

    fillPriceList($('#price-list'), quote.rows);
    fillPriceList($('#review-list'), quote.rows);

    $('#price-total').textContent = inr.format(quote.total);
    $('#review-total').textContent = inr.format(quote.total);

    var whatsapp = $('#whatsapp-link');

    if (whatsapp) {
      whatsapp.setAttribute('href', buildWhatsAppUrl(quote));
    }
  }

  var calcForm = $('#quote-form');

  calcForm.addEventListener('change', function () {
    syncChoiceClasses();
    renderSummary();
  });

  /* ---------- Explore buttons ---------- */

  $$('[data-explore]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var domainName = btn.getAttribute('data-explore');

      var radio = $$('input[name="domain"]').find(function (input) {
        return input.value === domainName;
      });

      if (radio) {
        radio.checked = true;
      }

      syncChoiceClasses();
      showStep(2, true);
      renderSummary();

      var calc = document.getElementById('calculator');

      if (calc) {
        calc.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    });
  });

  /* ---------- Quote submit & Google Sheets ---------- */

  // IMPORTANT: Replace this with your deployed Apps Script URL.
 var SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw2jgkCIIl36s6GTruy6Dt-YRSILXEtMUE7i8eFHMHYqBF-ONFcJo_Lu52LqV8NPJ8/exec";

  function makeRequestId() {
    var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    var bytes = new Uint32Array(6);

    (window.crypto || window.msCrypto).getRandomValues(bytes);

    var code = '';

    for (var i = 0; i < bytes.length; i++) {
      code += chars.charAt(bytes[i] % chars.length);
    }

    return 'CCA-' + code;
  }

  calcForm.addEventListener('submit', async function (event) {
    event.preventDefault();

    // Move to the next step when submitting an earlier step.
    if (currentStep < 3) {
      goToStep(currentStep + 1);
      return;
    }

    // Validate student details.
    if (!stepIsValid(1)) {
      showStep(1, true);
      return;
    }

    var quote = computeQuote();
    var requestId = makeRequestId();

    // Student and project information.
    var payload = {
      requestId: requestId,

      studentName: $('#student-name').value.trim(),
      email: $('#student-email').value.trim(),
      phone: $('#student-phone').value.trim(),

      college: $('#college-name').value.trim(),
      department: $('#department').value,
      year: $('#academic-year').value,

      projectType: quote.typeLabel,
      language: quote.language,
      domain: quote.domain,

      complexity: getChecked('complexity')
        .getAttribute('data-label'),

      addons: $$('input[name="addon"]:checked').map(function (item) {
        return item.parentElement
          .querySelector('.addon__name')
          .textContent.trim();
      }),

      estimatedPrice: quote.total
    };

    var submitBtn = $('#quote-submit');

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
      await fetch(SCRIPT_URL, {
  method: "POST",
  mode: "no-cors",
  headers: {
    "Content-Type": "text/plain;charset=utf-8"
  },
  body: JSON.stringify(payload)
});
      // Display request information.
      $('#request-id').textContent = requestId;

      $('#request-amount').textContent =
        inr.format(quote.total);

      $('#quote-success').hidden = false;

      // The browser cannot verify the Google Sheets response in no-cors.
      submitBtn.textContent = 'Request Sent — Check Sheet';

    } catch (error) {
      console.error('Submission error:', error);

      alert('Unable to send your request. Please try again.');

      submitBtn.disabled = false;
      submitBtn.textContent = 'Get My Quotation';
    }
  });

  /* ---------- Live field validation ---------- */

  $$('[data-rule]').forEach(function (input) {

    input.addEventListener('blur', function () {
      if (input.value) {
        validateInput(input);
      }
    });

    input.addEventListener('input', function () {
      if (input.classList.contains('is-invalid')) {
        validateInput(input);
      }
    });

  });

  /* ---------- Contact form ---------- */

  var contactForm = $('#contact-form');

  contactForm.addEventListener('submit', function (event) {
    event.preventDefault();

    var fields = $$('[data-rule]', contactForm);

    if (!validateAll(fields)) {
      return;
    }

    // Front-end only: connect this block to a backend or form service.
    var firstName =
      $('#contact-name').value.trim().split(' ')[0];

    $('#contact-status').textContent =
      'Thanks, ' + firstName + '. Your message has been received.';

    contactForm.reset();
  });

  /* ---------- Init ---------- */

  syncChoiceClasses();
  renderSummary();
  showStep(1, false);

})();
