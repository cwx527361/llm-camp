from fastapi import APIRouter, Request

router = APIRouter(tags=["system"])


@router.get("/meta")
def meta(request: Request) -> dict:
    settings = request.app.state.settings
    return {
        "name": settings.app_name,
        "version": settings.version,
        "locale": settings.locale,
        "features": {
            "content": True,
            "learning_loop": True,
            "labs": False,
            "training": False,
            "tutor": False,
            "interview": False,
            "frontier": False,
        },
    }
