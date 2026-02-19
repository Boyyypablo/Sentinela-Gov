"""
Serviço de notificação por email para alertas de anomalias.
"""

import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from app.config import settings


def send_alert_email(
    coleta_id: str,
    tipo: str,
    descricao: str,
    destinatarios: list[str] | None = None,
) -> bool:
    """
    Envia email de alerta sobre anomalia detectada.

    Returns:
        True se enviado com sucesso, False caso contrário.
    """
    if not settings.smtp_host or not settings.smtp_user or not settings.smtp_pass:
        return False

    to_list = destinatarios or []
    if settings.alert_email_to:
        to_list.extend(settings.alert_email_to.split(","))
    if not to_list:
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[Sentinela-Gov] Alerta: {tipo}"
    msg["From"] = settings.alert_email_from
    msg["To"] = ", ".join(to_list)

    html = f"""
    <html>
    <body style="font-family: sans-serif; padding: 20px;">
        <h2>Alerta de Anomalia - Sentinela-Gov</h2>
        <p><strong>Tipo:</strong> {tipo}</p>
        <p><strong>Descrição:</strong> {descricao}</p>
        <p><strong>Coleta ID:</strong> {coleta_id}</p>
        <hr>
        <p style="color: #666; font-size: 12px;">
            Este é um alerta automático do sistema Sentinela-Gov.
        </p>
    </body>
    </html>
    """
    msg.attach(MIMEText(html, "html"))

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
            server.starttls()
            server.login(settings.smtp_user, settings.smtp_pass)
            server.sendmail(settings.alert_email_from, to_list, msg.as_string())
        return True
    except Exception:
        return False
