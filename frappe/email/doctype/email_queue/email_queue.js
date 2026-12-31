// Copyright (c) 2016, Frappe Technologies and contributors
// For license information, please see license.txt

frappe.ui.form.on("Email Queue", {
	refresh: function (frm) {
		if (["Not Sent", "Partially Sent"].includes(frm.doc.status)) {
			let button = frm.add_custom_button(__("Send Now"), function () {
				frappe.call({
					method: "frappe.email.doctype.email_queue.email_queue.send_now",
					args: {
						name: frm.doc.name,
						force_send: true,
					},
					btn: button,
					callback: function () {
						frm.reload_doc();
						if (frappe.defaults.is_enabled("suspend_email_queue")) {
							frappe.show_alert(
								__(
									"Email queue is currently suspended. Resume to automatically send other emails."
								)
							);
						}
					},
				});
			});
		} else if (frm.doc.status == "Error") {
			frm.add_custom_button(__("Retry Sending"), function () {
				frm.call({
					method: "frappe.email.doctype.email_queue.email_queue.retry_sending",
					args: {
						queues: [frm.doc.name],
					},
					callback: function () {
						frm.reload_doc();
						frappe.show_alert({
							message: __(
								"Status Updated. The email will be picked up in the next scheduled run."
							),
							indicator: "green",
						});
					},
				});
			});
		}

		if (!frm.is_new()) {
			const button = frm.add_custom_button(__("Preview"), () => show_preview(frm, button));
		}

		if (frm.doc.__onload?.mute_emails) {
			frm.dashboard.set_headline(
				__("Automatic sending of emails is disabled via site config.")
			);
		}
	},
});

function show_preview(frm, btn) {
	frappe.call({
		method: "frappe.email.doctype.email_queue.email_queue.get_preview",
		args: { name: frm.doc.name },
		type: "GET",
		btn,
		callback: ({ message: email }) => {
			const dialog = new frappe.ui.Dialog({
				title: __("Preview"),
				size: "extra-large",
				fields: [{ fieldtype: "HTML", fieldname: "preview" }],
			});
			const $preview = dialog.fields_dict.preview.$wrapper;

			$("<h3 class='mt-0 mb-3'>")
				.text(email.subject || __("No Subject"))
				.appendTo($preview);

			const $header = $("<div class='mb-3'>").appendTo($preview);
			$("<div class='flex flex-wrap justify-between'>")
				.append(
					$("<div>").append(
						$("<b>").text(email.sender_name || email.sender),
						$("<span class='text-muted ml-2'>").text(
							email.sender_name ? `<${email.sender}>` : ""
						)
					),
					$("<div class='text-muted'>").text(
						__("Queued on {0}", [frappe.datetime.str_to_user(frm.doc.creation)])
					)
				)
				.appendTo($header);
			[
				[__("To"), email.to],
				[__("CC"), email.cc],
			]
				.filter(([, value]) => value)
				.forEach(([label, value]) => {
					$("<div class='text-muted'>").text(`${label}: ${value}`).appendTo($header);
				});

			if (email.content) {
				const $iframe = $(
					`<iframe class="w-full border rounded" height="500" sandbox="" referrerpolicy="no-referrer"></iframe>`
				).attr("title", __("Preview"));
				$iframe[0].srcdoc = `<!DOCTYPE html>
<base target="_blank">
<style>html { color-scheme: light; background: Canvas; color: CanvasText; font: 13px/1.5 Arial, sans-serif; }</style>
${email.content}`;
				$preview.append($iframe);
			} else {
				$("<div class='text-muted'>")
					.text(
						email.is_redacted
							? __("The content of this email was removed after it was sent.")
							: __("This email has no content.")
					)
					.appendTo($preview);
			}

			const $attachments = $("<div class='flex flex-wrap mt-3'>").appendTo($preview);
			email.attachments.forEach((name) => {
				$("<div class='border rounded px-3 py-2 mr-2 mb-2'>")
					.text(name)
					.prepend(frappe.utils.icon("paperclip", "sm", "", "", "mr-2"))
					.appendTo($attachments);
			});
			dialog.show();
		},
	});
}
