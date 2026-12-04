package handlers

import (
	"github.com/gin-gonic/gin"

	"gonote/internal/apperr"
)

func respondError(c *gin.Context, err error) {
	status := apperr.HTTPStatus(err)
	c.JSON(status, gin.H{"error": err.Error()})
}
